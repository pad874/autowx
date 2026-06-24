import { app, BrowserWindow, ipcMain, screen } from 'electron'
import { join } from 'path'
import { handleCaptureWechat } from './capture'
import { handleOcrRecognize, handleOcrRecognizeRegion, initOcr } from './ocr'
import { handleGetConversations } from './conversation-parser'
import { handleGetManualChatMessages, handleGetMessages } from './message-parser'
import { handleGetWechatWindowInfo, handleAlignWechat } from './window'
import { handleRpaRun, handleRpaStatus, handleRpaStop } from './rpa/scheduler'
import { IPC_CHANNELS } from '../shared/types'

let mainWindow: BrowserWindow | null = null

function createWindow() {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize

  mainWindow = new BrowserWindow({
    width: Math.floor(screenWidth * 0.45),
    height: screenHeight,
    x: Math.floor(screenWidth * 0.55),
    y: 0,
    frame: false,
    transparent: false,
    backgroundColor: '#f3f3f3',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    titleBarStyle: 'hidden',
    resizable: true,
    minWidth: 400,
    minHeight: 600,
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpcHandlers() {
  ipcMain.handle(IPC_CHANNELS.CAPTURE_WECHAT, handleCaptureWechat)
  ipcMain.handle(IPC_CHANNELS.OCR_RECOGNIZE, (_e, imagePath: string) => handleOcrRecognize(imagePath))
  ipcMain.handle(IPC_CHANNELS.OCR_RECOGNIZE_REGION, (_e, region) => handleOcrRecognizeRegion(region))
  ipcMain.handle(IPC_CHANNELS.GET_CONVERSATIONS, handleGetConversations)
  ipcMain.handle(IPC_CHANNELS.GET_MESSAGES, (_e, conversationId: string) => handleGetMessages(conversationId))
  ipcMain.handle(IPC_CHANNELS.GET_MANUAL_CHAT_MESSAGES, handleGetManualChatMessages)
  ipcMain.handle(IPC_CHANNELS.RPA_RUN, (_e, flowId: string) => handleRpaRun(flowId))
  ipcMain.handle(IPC_CHANNELS.RPA_STOP, handleRpaStop)
  ipcMain.handle(IPC_CHANNELS.RPA_STATUS, handleRpaStatus)
  ipcMain.handle(IPC_CHANNELS.WECHAT_WINDOW_INFO, handleGetWechatWindowInfo)
  ipcMain.handle(IPC_CHANNELS.WECHAT_ALIGN, handleAlignWechat)
  ipcMain.handle(IPC_CHANNELS.WINDOW_MINIMIZE, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.minimize()
  })
  ipcMain.handle(IPC_CHANNELS.WINDOW_MAXIMIZE, (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    if (win.isMaximized()) win.unmaximize()
    else win.maximize()
  })
  ipcMain.handle(IPC_CHANNELS.WINDOW_CLOSE, (event) => {
    BrowserWindow.fromWebContents(event.sender)?.close()
  })
}

app.whenReady().then(async () => {
  await initOcr()
  registerIpcHandlers()
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  app.quit()
})
