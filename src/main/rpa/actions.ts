import { captureSessionList } from '../capture'
import { handleGetConversations } from '../conversation-parser'
import type { RpaAction } from '../../shared/types'

export interface RpaContext {
  screenshots: Map<string, Buffer>
  variables: Record<string, unknown>
}

function readNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export async function executeAction(action: RpaAction, context: RpaContext): Promise<unknown> {
  switch (action.type) {
    case 'screenshot': {
      const target = String(action.params.target || 'session_list')
      const count = readNumber(action.params.count, 5)
      const buffer = await captureSessionList(count)
      if (!buffer) throw new Error('未找到微信窗口，无法截图')
      context.screenshots.set(target, buffer)
      return { target, bytes: buffer.length }
    }

    case 'ocr': {
      const target = String(action.params.target || 'session_list')
      if (target === 'session_list') {
        const conversations = await handleGetConversations()
        context.variables.conversations = conversations
        return conversations
      }
      throw new Error(`不支持的 OCR 目标: ${target}`)
    }

    case 'wait': {
      const ms = readNumber(action.params.ms, 500)
      await new Promise((resolve) => setTimeout(resolve, ms))
      return { waitedMs: ms }
    }

    case 'click':
    case 'type':
    case 'scroll':
    case 'if':
      throw new Error(`动作 ${action.type} 尚未接入桌面自动化执行器`)

    default:
      throw new Error(`未知 RPA 动作: ${(action as RpaAction).type}`)
  }
}
