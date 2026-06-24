import sharp from 'sharp'
import { captureSessionList, splitConversationItems } from './capture'
import { recognizeImage } from './ocr'
import type { Conversation, OcrResult } from '../shared/types'
import { MAX_CONVERSATIONS, UNREAD_DOT_COLOR, UNREAD_DOT_THRESHOLD } from '../shared/constants'

interface ConversationTextRegion {
  buffer: Buffer
  width: number
  height: number
}

async function detectUnreadDot(itemBuffer: Buffer): Promise<number> {
  const meta = await sharp(itemBuffer).metadata()
  const raw = await sharp(itemBuffer).raw().toBuffer()
  const channels = meta.channels || 4
  const width = meta.width || 1
  const height = meta.height || 1
  const startX = Math.floor(width * 0.78)
  const endX = Math.floor(width * 0.98)
  let redPixels = 0

  for (let y = 0; y < height; y++) {
    for (let x = startX; x < endX; x++) {
      const idx = (y * width + x) * channels
      const r = raw[idx] || 0
      const g = raw[idx + 1] || 0
      const b = raw[idx + 2] || 0
      if (
        Math.abs(r - UNREAD_DOT_COLOR.r) < UNREAD_DOT_THRESHOLD &&
        Math.abs(g - UNREAD_DOT_COLOR.g) < UNREAD_DOT_THRESHOLD &&
        Math.abs(b - UNREAD_DOT_COLOR.b) < UNREAD_DOT_THRESHOLD
      ) {
        redPixels++
      }
    }
  }

  return redPixels > 8 ? 1 : 0
}

async function cropConversationTextRegion(sessionListBuffer: Buffer): Promise<ConversationTextRegion> {
  const meta = await sharp(sessionListBuffer).metadata()
  const width = meta.width || 1
  const height = meta.height || 1
  const left = Math.max(48, Math.floor(width * 0.22))
  const right = Math.max(left + 1, Math.floor(width * 0.88))
  const regionWidth = right - left

  const buffer = await sharp(sessionListBuffer)
    .extract({
      left,
      top: 0,
      width: regionWidth,
      height,
    })
    .png()
    .toBuffer()

  return { buffer, width: regionWidth, height }
}

function cleanOcrLine(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[|_~`]+/g, '')
    .replace(/^[·.。,\s]+|[·.。,\s]+$/g, '')
    .replace(/\s+(今天|昨天|前天|昨|星期[一二三四五六日天]?|周[一二三四五六日天]?|上午|下午)?\s*\d{0,2}:?\d{0,2}$/g, '')
    .replace(/\s+(今天|昨天|前天|昨|星期[一二三四五六日天]?|周[一二三四五六日天]?)$/g, '')
    .trim()
}

function isTimeLike(text: string): boolean {
  return /^(\d{1,2}(:\d{0,2})?$|上午|下午|昨天|星期|周[一二三四五六日天])/.test(text)
}

function isGroupConversation(name: string): boolean {
  return /(\u7fa4|\u7fa4\u804a|\(\d+\)|\uff08\d+\uff09|\[\d+\]|\u3010\d+\u3011)/.test(name)
}

function estimateOcrScale(ocrResults: OcrResult[], imageWidth: number, imageHeight: number): number {
  const maxRight = ocrResults.reduce((max, result) => Math.max(max, result.bbox.x + result.bbox.width), 0)
  const maxBottom = ocrResults.reduce((max, result) => Math.max(max, result.bbox.y + result.bbox.height), 0)
  const detectedScale = Math.max(maxRight / Math.max(1, imageWidth), maxBottom / Math.max(1, imageHeight))

  if (detectedScale > 2.35) return 3
  if (detectedScale > 1.35) return 2
  return imageWidth < 700 ? 2 : 1
}

function groupOcrByConversationRows(
  ocrResults: OcrResult[],
  count: number,
  imageWidth: number,
  imageHeight: number
): string[][] {
  const rows = Array.from({ length: count }, () => [] as { text: string; x: number; y: number }[])
  const scale = estimateOcrScale(ocrResults, imageWidth, imageHeight)
  const rowHeight = (imageHeight / count) * scale

  for (const result of ocrResults) {
    const text = cleanOcrLine(result.text)
    if (!text || isTimeLike(text)) continue
    if (result.bbox.x > imageWidth * 0.82) continue

    const centerY = result.bbox.y + result.bbox.height / 2
    const rowIndex = Math.max(0, Math.min(count - 1, Math.floor(centerY / rowHeight)))
    rows[rowIndex].push({ text, x: result.bbox.x, y: result.bbox.y })
  }

  return rows.map((row) => row
    .sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y))
    .map((line) => line.text)
  )
}

function parseConversationItem(lines: string[], itemIndex: number, unreadCount: number): Conversation {
  const filteredLines = lines.filter((line) => line.length > 0 && !isTimeLike(line))

  const name = filteredLines[0] || `Unknown-${itemIndex + 1}`
  const lastMessage = filteredLines[1] || ''

  return {
    id: `conv-${itemIndex}-${Date.now()}`,
    name,
    type: isGroupConversation(name) ? 'group' : 'private',
    lastMessage,
    unreadCount,
    messages: [],
  }
}

export async function handleGetConversations(): Promise<Conversation[]> {
  const sessionListBuffer = await captureSessionList(MAX_CONVERSATIONS)
  if (!sessionListBuffer) return []

  const items = await splitConversationItems(sessionListBuffer, MAX_CONVERSATIONS)
  const textRegion = await cropConversationTextRegion(sessionListBuffer)
  const [ocrResults, unreadCounts] = await Promise.all([
    recognizeImage(textRegion.buffer),
    Promise.all(items.map((item) => detectUnreadDot(item))),
  ])
  const rows = groupOcrByConversationRows(
    ocrResults,
    MAX_CONVERSATIONS,
    textRegion.width,
    textRegion.height
  )
  const conversations = rows.map((lines, index) => parseConversationItem(lines, index, unreadCounts[index] || 0))

  return conversations.filter((conversation) => conversation.name.trim().length > 0)
}
