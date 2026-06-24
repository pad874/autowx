import { ipcRenderer, contextBridge } from 'electron'
import type { Conversation, ManualChatCaptureResult, Message, OcrResult, WechatWindowInfo } from '@shared/types'
import { IPC_CHANNELS } from '@shared/types'

const api = {
  captureWechat: (): Promise<string> =>
    ipcRenderer.invoke(IPC_CHANNELS.CAPTURE_WECHAT),

  ocrRecognize: (imagePath: string): Promise<OcrResult[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.OCR_RECOGNIZE, imagePath),

  ocrRecognizeRegion: (region: { x: number; y: number; width: number; height: number }): Promise<OcrResult[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.OCR_RECOGNIZE_REGION, region),

  getConversations: (): Promise<Conversation[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_CONVERSATIONS),

  getMessages: (conversationId: string): Promise<Message[]> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MESSAGES, conversationId),

  getManualChatMessages: (): Promise<ManualChatCaptureResult> =>
    ipcRenderer.invoke(IPC_CHANNELS.GET_MANUAL_CHAT_MESSAGES),

  rpaRun: (flowId: string): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.RPA_RUN, flowId),

  rpaStop: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.RPA_STOP),

  rpaStatus: (): Promise<string> =>
    ipcRenderer.invoke(IPC_CHANNELS.RPA_STATUS),

  getWechatWindowInfo: (): Promise<WechatWindowInfo | null> =>
    ipcRenderer.invoke(IPC_CHANNELS.WECHAT_WINDOW_INFO),

  alignWechat: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.WECHAT_ALIGN),

  minimizeWindow: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MINIMIZE),

  maximizeWindow: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_MAXIMIZE),

  closeWindow: (): Promise<void> =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_CLOSE),
}

contextBridge.exposeInMainWorld('api', api)
