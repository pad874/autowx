import Tesseract from 'tesseract.js'
import { app } from 'electron'
import { execFile } from 'child_process'
import { existsSync, mkdirSync } from 'fs'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import sharp from 'sharp'
import type { OcrResult } from '../shared/types'

let tesseractWorker: Tesseract.Worker | null = null
let paddleAvailable: boolean | null = null

function getProjectRoot(): string {
  return app.isPackaged ? process.resourcesPath : process.cwd()
}

function getTessdataPath(): string {
  const tessdataPath = join(getProjectRoot(), 'resources', 'tessdata')
  if (!existsSync(tessdataPath)) {
    mkdirSync(tessdataPath, { recursive: true })
  }
  return tessdataPath
}

function getPaddleScriptPath(): string {
  return join(getProjectRoot(), 'scripts', 'paddle_ocr.py')
}

function getPythonCommand(): { command: string; argsPrefix: string[] } {
  const venvPython = join(getProjectRoot(), '.venv', 'Scripts', 'python.exe')
  if (existsSync(venvPython)) {
    return { command: venvPython, argsPrefix: [] }
  }
  return { command: 'py', argsPrefix: ['-3.12'] }
}

function runPython(args: string[], timeout = 120000): Promise<string> {
  const python = getPythonCommand()
  return new Promise((resolve, reject) => {
    execFile(
      python.command,
      [...python.argsPrefix, ...args],
      {
        timeout,
        maxBuffer: 1024 * 1024 * 10,
        env: {
          ...process.env,
          PYTHONIOENCODING: 'utf-8',
          PYTHONUTF8: '1',
        },
      },
      (err, stdout, stderr) => {
        if (err) {
          reject(new Error(stderr.trim() || err.message))
          return
        }
        resolve(stdout.trim())
      }
    )
  })
}

export async function initOcr(): Promise<void> {
  paddleAvailable = await checkPaddleAvailable()
}

async function checkPaddleAvailable(): Promise<boolean> {
  if (paddleAvailable !== null) return paddleAvailable

  try {
    const output = await runPython([getPaddleScriptPath(), '--check'], 30000)
    const parsed = JSON.parse(output)
    paddleAvailable = !!parsed.ok
  } catch {
    paddleAvailable = false
  }
  return paddleAvailable
}

async function getTesseractWorker(): Promise<Tesseract.Worker> {
  if (tesseractWorker) return tesseractWorker

  const tessdataPath = getTessdataPath()
  tesseractWorker = await Tesseract.createWorker('chi_sim+eng', 1, {
    cachePath: tessdataPath,
    langPath: tessdataPath,
    gzip: false,
    logger: () => {},
  })
  await tesseractWorker.setParameters({
    tessedit_pageseg_mode: Tesseract.PSM.SINGLE_BLOCK,
    preserve_interword_spaces: '1',
    user_defined_dpi: '300',
  })
  return tesseractWorker
}

async function preprocessForPaddle(imageBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(imageBuffer).metadata()
  const width = metadata.width || 1
  const scale = width < 700 ? 2 : 1

  return sharp(imageBuffer)
    .resize({
      width: Math.round(width * scale),
      kernel: sharp.kernel.lanczos3,
      withoutEnlargement: false,
    })
    .normalize()
    .sharpen({ sigma: 0.6, m1: 0.8, m2: 1.4 })
    .png()
    .toBuffer()
}

async function preprocessForTesseract(imageBuffer: Buffer): Promise<Buffer> {
  const metadata = await sharp(imageBuffer).metadata()
  const width = metadata.width || 1
  const scale = width < 500 ? 3 : 2

  return sharp(imageBuffer)
    .resize({
      width: Math.round(width * scale),
      kernel: sharp.kernel.lanczos3,
      withoutEnlargement: false,
    })
    .grayscale()
    .normalize()
    .linear(1.25, -8)
    .sharpen({ sigma: 0.8, m1: 1.1, m2: 1.8 })
    .png()
    .toBuffer()
}

function parsePaddleOutput(output: string): OcrResult[] {
  const parsed = JSON.parse(output)
  if (!parsed.ok) {
    throw new Error(parsed.error || 'PaddleOCR failed')
  }
  return (parsed.results || []).map((item: any) => ({
    text: String(item.text || '').trim(),
    confidence: Number(item.confidence || 0) * 100,
    bbox: {
      x: Number(item.bbox?.x || 0),
      y: Number(item.bbox?.y || 0),
      width: Number(item.bbox?.width || 0),
      height: Number(item.bbox?.height || 0),
    },
  })).filter((item: OcrResult) => item.text.length > 0)
}

async function recognizeWithPaddle(imageBuffer: Buffer): Promise<OcrResult[]> {
  const preparedBuffer = await preprocessForPaddle(imageBuffer)
  const tempDir = await mkdtemp(join(tmpdir(), 'autowx-ocr-'))
  const imagePath = join(tempDir, 'input.png')

  try {
    await writeFile(imagePath, preparedBuffer)
    const output = await runPython([getPaddleScriptPath(), imagePath])
    return parsePaddleOutput(output)
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

async function recognizeWithTesseract(imageBuffer: Buffer): Promise<OcrResult[]> {
  const worker = await getTesseractWorker()
  const preparedBuffer = await preprocessForTesseract(imageBuffer)
  const result = await worker.recognize(preparedBuffer)
  const lines = result.data.lines || []

  return lines.map((line: any) => ({
    text: line.text.trim(),
    confidence: line.confidence,
    bbox: {
      x: line.bbox.x0,
      y: line.bbox.y0,
      width: line.bbox.x1 - line.bbox.x0,
      height: line.bbox.y1 - line.bbox.y0,
    },
  }))
}

export async function recognizeImage(imageBuffer: Buffer): Promise<OcrResult[]> {
  if (await checkPaddleAvailable()) {
    try {
      return await recognizeWithPaddle(imageBuffer)
    } catch (error) {
      console.warn('PaddleOCR failed, falling back to Tesseract:', error)
      paddleAvailable = false
    }
  }
  return recognizeWithTesseract(imageBuffer)
}

export async function handleOcrRecognize(imagePath: string): Promise<OcrResult[]> {
  const fs = await import('fs')
  const buffer = fs.readFileSync(imagePath)
  return recognizeImage(buffer)
}

export async function handleOcrRecognizeRegion(region: {
  x: number
  y: number
  width: number
  height: number
}): Promise<OcrResult[]> {
  const { captureWechatWindow } = await import('./capture')
  const fullBuffer = await captureWechatWindow()
  if (!fullBuffer) return []

  const croppedBuffer = await sharp(fullBuffer)
    .extract({
      left: region.x,
      top: region.y,
      width: region.width,
      height: region.height,
    })
    .png()
    .toBuffer()

  return recognizeImage(croppedBuffer)
}
