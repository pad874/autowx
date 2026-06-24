export interface Conversation {
  id: string
  name: string
  type: 'private' | 'group'
  lastMessage: string
  unreadCount: number
  messages: Message[]
}

export interface Message {
  id: string
  sender: string
  content: string
  timestamp: number
  type: 'text' | 'image' | 'file' | 'link'
}

export interface OcrResult {
  text: string
  confidence: number
  bbox: { x: number; y: number; width: number; height: number }
}

export interface WechatWindowInfo {
  hwnd: number
  x: number
  y: number
  width: number
  height: number
  dpiScale: number
}

export interface ManualChatCaptureResult {
  conversation: Conversation
  sourceWindowTitle: string
}

export interface RpaAction {
  type: 'screenshot' | 'ocr' | 'click' | 'type' | 'scroll' | 'wait' | 'if'
  params: Record<string, unknown>
}

export interface RpaFlow {
  id: string
  name: string
  actions: RpaAction[]
  status: 'idle' | 'running' | 'paused' | 'error' | 'completed'
  logs: RpaLog[]
}

export interface RpaLog {
  timestamp: number
  action: string
  result?: unknown
  error?: string
  screenshot?: string
}

export const IPC_CHANNELS = {
  CAPTURE_WECHAT: 'capture:wechat',
  OCR_RECOGNIZE: 'ocr:recognize',
  OCR_RECOGNIZE_REGION: 'ocr:recognize-region',
  GET_CONVERSATIONS: 'conversations:get',
  GET_MESSAGES: 'messages:get',
  GET_MANUAL_CHAT_MESSAGES: 'messages:get-manual-chat',
  RPA_RUN: 'rpa:run',
  RPA_STOP: 'rpa:stop',
  RPA_STATUS: 'rpa:status',
  WECHAT_WINDOW_INFO: 'wechat:window-info',
  WECHAT_ALIGN: 'wechat:align',
  WINDOW_MINIMIZE: 'window:minimize',
  WINDOW_MAXIMIZE: 'window:maximize',
  WINDOW_CLOSE: 'window:close',
} as const
