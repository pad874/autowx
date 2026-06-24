import screenshot from 'screenshot-desktop'
import sharp from 'sharp'
import { findForegroundWechatWindow, findWechatWindow, type LocatedWechatWindow } from './window'
import { CONVERSATION_ITEM_HEIGHT, CONVERSATION_LIST_TOP_OFFSET } from '../shared/constants'

export interface SessionRegion {
  left: number
  top: number
  width: number
  height: number
}

const SESSION_LIST_RATIOS = {
  xRatio: 0,
  widthRatio: 0.34,
}

const MESSAGE_AREA_RATIOS = {
  xRatio: 0.34,
  yRatio: 0.08,
  widthRatio: 0.66,
  bottomInputRatio: 0.28,
}

const MANUAL_CHAT_AREA_RATIOS = {
  xRatio: 0,
  yRatio: 0.1,
  widthRatio: 1,
  bottomInputRatio: 0.3,
}

export interface CapturedChatArea {
  buffer: Buffer
  sourceWindowTitle: string
}

async function getScreenBuffer(): Promise<Buffer> {
  const imgPath = await screenshot({ format: 'png' })
  return sharp(imgPath).png().toBuffer()
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function captureWindowRegion(
  windowInfo: LocatedWechatWindow,
  ratios: typeof MESSAGE_AREA_RATIOS
): Promise<Buffer> {
  const { x, y, width, height } = windowInfo.rect
  const left = x + Math.round(width * ratios.xRatio)
  const top = y + Math.round(height * ratios.yRatio)
  const regionWidth = Math.max(1, Math.round(width * ratios.widthRatio))
  const regionHeight = Math.max(1, Math.round(height * (1 - ratios.yRatio - ratios.bottomInputRatio)))

  const screenBuffer = await getScreenBuffer()
  return sharp(screenBuffer)
    .extract({
      left,
      top,
      width: Math.min(regionWidth, x + width - left),
      height: Math.min(regionHeight, y + height - top),
    })
    .png()
    .toBuffer()
}

export async function captureWechatWindow(): Promise<Buffer | null> {
  const windowInfo = await findWechatWindow()
  if (!windowInfo) return null

  const screenBuffer = await getScreenBuffer()
  const { x, y, width, height } = windowInfo.rect

  return sharp(screenBuffer)
    .extract({ left: x, top: y, width, height })
    .png()
    .toBuffer()
}

export async function captureSessionList(count: number = 5): Promise<Buffer | null> {
  const windowInfo = await findWechatWindow()
  if (!windowInfo) return null

  const { x, y, width, height } = windowInfo.rect
  const r = SESSION_LIST_RATIOS
  const itemHeight = Math.round(CONVERSATION_ITEM_HEIGHT * windowInfo.dpiScale)
  const top = y + Math.round(CONVERSATION_LIST_TOP_OFFSET * windowInfo.dpiScale)

  const region: SessionRegion = {
    left: x + Math.round(width * r.xRatio),
    top,
    width: Math.round(width * r.widthRatio),
    height: Math.min(height - (top - y), itemHeight * count),
  }

  const screenBuffer = await getScreenBuffer()
  return sharp(screenBuffer)
    .extract({ left: region.left, top: region.top, width: region.width, height: region.height })
    .png()
    .toBuffer()
}

export async function captureMessageArea(): Promise<Buffer | null> {
  const windowInfo = await findWechatWindow()
  if (!windowInfo) return null

  return captureWindowRegion(windowInfo, MESSAGE_AREA_RATIOS)
}

export async function captureManualChatArea(waitMs: number = 1800): Promise<CapturedChatArea | null> {
  if (waitMs > 0) {
    await sleep(waitMs)
  }

  const mainWindowInfo = await findWechatWindow()
  const foregroundWindowInfo = await findForegroundWechatWindow()
  const targetWindow = foregroundWindowInfo || mainWindowInfo
  if (!targetWindow) return null

  const isDetachedChatWindow =
    !!foregroundWindowInfo &&
    (!mainWindowInfo || foregroundWindowInfo.hwnd !== mainWindowInfo.hwnd)
  const ratios = isDetachedChatWindow ? MANUAL_CHAT_AREA_RATIOS : MESSAGE_AREA_RATIOS

  return {
    buffer: await captureWindowRegion(targetWindow, ratios),
    sourceWindowTitle: targetWindow.title || 'WeChat',
  }
}

export async function handleCaptureWechat(): Promise<string> {
  const buffer = await captureWechatWindow()
  if (!buffer) return ''
  return `data:image/png;base64,${buffer.toString('base64')}`
}

export async function splitConversationItems(sessionListBuffer: Buffer, count: number = 5): Promise<Buffer[]> {
  const meta = await sharp(sessionListBuffer).metadata()
  const itemHeight = Math.floor((meta.height || 400) / count)
  const imgWidth = meta.width || 300

  const chunks: Buffer[] = []
  for (let i = 0; i < count; i++) {
    const chunk = await sharp(sessionListBuffer)
      .extract({ left: 0, top: i * itemHeight, width: imgWidth, height: itemHeight })
      .png()
      .toBuffer()
    chunks.push(chunk)
  }
  return chunks
}
