import sharp from 'sharp'
import { captureManualChatArea, captureMessageArea } from './capture'
import { recognizeImage } from './ocr'
import { clickWechatConversation } from './window'
import type { ManualChatCaptureResult, Message, OcrResult } from '../shared/types'

interface ParsedLine {
  text: string
  x: number
  y: number
  width: number
  height: number
  side: 'me' | 'contact'
}

function parseConversationIndex(conversationId: string): number | null {
  const match = /^conv-(\d+)-/.exec(conversationId)
  if (!match) return null

  const index = Number(match[1])
  return Number.isInteger(index) && index >= 0 ? index : null
}

function cleanMessageText(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/[|_~`]+/g, '')
    .replace(/^[·.。,\s]+|[·.。,\s]+$/g, '')
    .trim()
}

function isMessageNoise(text: string): boolean {
  if (!text) return true
  if (/^((今天|昨天|前天|星期[一二三四五六日天]|周[一二三四五六日天])\s*)?(上午|下午)?\s*\d{1,2}:\d{2}$/.test(text)) {
    return true
  }
  if (/^\d{4}[/-]\d{1,2}[/-]\d{1,2}/.test(text)) return true
  return /^(发送|按住 说话|聊天信息|查看更多消息|以下为新消息)$/.test(text)
}

function toParsedLines(results: OcrResult[], imageWidth: number): ParsedLine[] {
  const maxRight = results.reduce((max, result) => {
    return Math.max(max, result.bbox.x + result.bbox.width)
  }, imageWidth)
  const canvasWidth = Math.max(imageWidth, maxRight)

  return results
    .map((result) => {
      const text = cleanMessageText(result.text)
      const centerX = result.bbox.x + result.bbox.width / 2
      return {
        text,
        x: result.bbox.x,
        y: result.bbox.y,
        width: result.bbox.width,
        height: result.bbox.height,
        side: centerX > canvasWidth * 0.56 ? 'me' as const : 'contact' as const,
      }
    })
    .filter((line) => !isMessageNoise(line.text))
    .sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y))
}

function parseMessagesFromOcr(results: OcrResult[], imageWidth: number): Message[] {
  const lines = toParsedLines(results, imageWidth)
  if (lines.length === 0) return []

  const medianHeight = [...lines].sort((a, b) => a.height - b.height)[Math.floor(lines.length / 2)]?.height || 18
  const mergeGap = Math.max(22, medianHeight * 1.35)
  const messages: Message[] = []
  let lastLine: ParsedLine | null = null

  for (const line of lines) {
    const previous = messages[messages.length - 1]
    const canMerge =
      previous &&
      previous.sender === line.side &&
      lastLine &&
      line.y - (lastLine.y + lastLine.height) <= mergeGap

    if (canMerge) {
      previous.content = `${previous.content}\n${line.text}`
      lastLine = line
      continue
    }

    messages.push({
      id: `msg-${messages.length}-${Date.now()}`,
      sender: line.side,
      content: line.text,
      timestamp: Date.now(),
      type: 'text',
    })
    lastLine = line
  }

  return messages
}

function buildManualConversation(sourceWindowTitle: string, messages: Message[]): ManualChatCaptureResult {
  const name = sourceWindowTitle.trim() || '手动聊天窗口'

  return {
    sourceWindowTitle: name,
    conversation: {
      id: `manual-chat-${Date.now()}`,
      name,
      type: 'private',
      lastMessage: messages[messages.length - 1]?.content || '',
      unreadCount: 0,
      messages,
    },
  }
}

export async function handleGetMessages(conversationId: string): Promise<Message[]> {
  const index = parseConversationIndex(conversationId)
  if (index !== null) {
    await clickWechatConversation(index)
  }

  const messageAreaBuffer = await captureMessageArea()
  if (!messageAreaBuffer) return []

  const metadata = await sharp(messageAreaBuffer).metadata()
  const ocrResults = await recognizeImage(messageAreaBuffer)
  return parseMessagesFromOcr(ocrResults, metadata.width || 1)
}

export async function handleGetManualChatMessages(): Promise<ManualChatCaptureResult> {
  const captured = await captureManualChatArea()
  if (!captured) {
    throw new Error('未找到微信聊天窗口，无法识别消息')
  }

  const metadata = await sharp(captured.buffer).metadata()
  const ocrResults = await recognizeImage(captured.buffer)
  const messages = parseMessagesFromOcr(ocrResults, metadata.width || 1)
  return buildManualConversation(captured.sourceWindowTitle, messages)
}
