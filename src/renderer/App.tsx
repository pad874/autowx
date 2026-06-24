import React, { useCallback, useEffect, useState } from 'react'
import WindowFrame from './components/WinWindow/WindowFrame'
import ConversationList from './components/ChatPanel/ConversationList'
import MessageView from './components/ChatPanel/MessageView'
import OcrResult from './components/ChatPanel/OcrResult'
import FlowList from './components/RpaPanel/FlowList'
import RunButton from './components/RpaPanel/RunButton'
import StatusBar from './components/WinWindow/StatusBar'
import type { Conversation, ManualChatCaptureResult, Message, OcrResult as OcrLine, RpaFlow, WechatWindowInfo } from '@shared/types'

declare global {
  interface Window {
    api: {
      captureWechat: () => Promise<string>
      ocrRecognize: (imagePath: string) => Promise<OcrLine[]>
      ocrRecognizeRegion: (region: { x: number; y: number; width: number; height: number }) => Promise<OcrLine[]>
      getConversations: () => Promise<Conversation[]>
      getMessages: (conversationId: string) => Promise<Message[]>
      getManualChatMessages: () => Promise<ManualChatCaptureResult>
      rpaRun: (flowId: string) => Promise<void>
      rpaStop: () => Promise<void>
      rpaStatus: () => Promise<string>
      getWechatWindowInfo: () => Promise<WechatWindowInfo | null>
      alignWechat: () => Promise<void>
      minimizeWindow: () => Promise<void>
      maximizeWindow: () => Promise<void>
      closeWindow: () => Promise<void>
    }
  }
}

const api = window.api

const defaultFlow: RpaFlow = {
  id: 'flow-capture-5',
  name: '识别前 5 个对话',
  actions: [
    { type: 'screenshot', params: { target: 'session_list', count: 5 } },
    { type: 'ocr', params: { target: 'session_list', count: 5 } },
  ],
  status: 'idle',
  logs: [],
}

export default function App() {
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedConv, setSelectedConv] = useState<string | null>(null)
  const [wechatInfo, setWechatInfo] = useState<WechatWindowInfo | null>(null)
  const [ocrText, setOcrText] = useState<string>('')
  const [flowStatus, setFlowStatus] = useState<string>('idle')
  const [loading, setLoading] = useState(false)
  const [messageLoading, setMessageLoading] = useState(false)
  const [manualLoading, setManualLoading] = useState(false)
  const [manualHint, setManualHint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.getWechatWindowInfo().then(setWechatInfo).catch(() => setWechatInfo(null))
  }, [])

  const refreshStatus = useCallback(async () => {
    const nextStatus = await api.rpaStatus()
    setFlowStatus(nextStatus)
  }, [])

  const loadMessages = useCallback(async (conversationId: string) => {
    setMessageLoading(true)
    setError(null)
    try {
      const messages = await api.getMessages(conversationId)
      setConversations((items) =>
        items.map((item) => item.id === conversationId ? { ...item, messages } : item)
      )
    } catch (e) {
      setError(e instanceof Error ? e.message : '消息区 OCR 识别失败')
    } finally {
      setMessageLoading(false)
    }
  }, [])

  const handleCapture = useCallback(async () => {
    setLoading(true)
    setError(null)
    setFlowStatus('running')
    try {
      await api.rpaRun(defaultFlow.id)
      const result = await api.getConversations()
      setConversations(result)
      const firstConversation = result[0]
      if (firstConversation) {
        setSelectedConv(firstConversation.id)
        await loadMessages(firstConversation.id)
      }
      await refreshStatus()
    } catch (e) {
      setFlowStatus('error')
      setError(e instanceof Error ? e.message : '截图或识别失败')
    } finally {
      setLoading(false)
    }
  }, [loadMessages, refreshStatus])

  const handleSelectConversation = useCallback((conversationId: string) => {
    setSelectedConv(conversationId)
    if (conversationId.startsWith('manual-chat-')) return
    void loadMessages(conversationId)
  }, [loadMessages])

  const handleManualChatCapture = useCallback(async () => {
    setManualLoading(true)
    setMessageLoading(true)
    setError(null)
    setManualHint('请在 2 秒内切换到已打开的微信聊天窗口')
    try {
      const result = await api.getManualChatMessages()
      setConversations((items) => [
        result.conversation,
        ...items.filter((item) => !item.id.startsWith('manual-chat-')),
      ])
      setSelectedConv(result.conversation.id)
      setManualHint(`已识别：${result.sourceWindowTitle}`)
      const info = await api.getWechatWindowInfo().catch(() => null)
      setWechatInfo(info)
    } catch (e) {
      setError(e instanceof Error ? e.message : '手动聊天 OCR 识别失败')
    } finally {
      setManualLoading(false)
      setMessageLoading(false)
    }
  }, [])

  const handleAlign = useCallback(async () => {
    await api.alignWechat()
    const info = await api.getWechatWindowInfo()
    setWechatInfo(info)
  }, [])

  const handleOcrCapture = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const base64 = await api.captureWechat()
      if (!base64) {
        setError('未找到微信窗口')
        return
      }
      const results = await api.ocrRecognizeRegion({
        x: 0,
        y: 60,
        width: 250,
        height: 400,
      })
      setOcrText(results.map((r) => r.text).join('\n'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OCR 识别失败')
    } finally {
      setLoading(false)
    }
  }, [])

  const selected = conversations.find((c) => c.id === selectedConv)
  const flows = [{ ...defaultFlow, status: flowStatus as RpaFlow['status'] }]

  return (
    <WindowFrame title="AutoWX - WeChat RPA" onAlign={handleAlign}>
      <div className="app-layout">
        <aside className="app-sidebar">
          <div className="sidebar-header">
            <h3>RPA 控制面板</h3>
            <RunButton
              loading={loading}
              manualLoading={manualLoading}
              onRun={handleCapture}
              onOcr={handleOcrCapture}
              onManualChat={handleManualChatCapture}
            />
            <FlowList flows={flows} currentStatus={flowStatus} />
          </div>
          <ConversationList
            conversations={conversations}
            selectedId={selectedConv}
            onSelect={handleSelectConversation}
          />
        </aside>
        <main className="app-main">
          {error && <div className="error-banner">{error}</div>}
          {manualHint && <div className="info-banner">{manualHint}</div>}
          {selected ? (
            <MessageView
              conversation={selected}
              loading={messageLoading}
              onRefresh={() => {
                if (selected.id.startsWith('manual-chat-')) {
                  void handleManualChatCapture()
                  return
                }
                void loadMessages(selected.id)
              }}
            />
          ) : (
            <div className="empty-state">
              <p>点击“识别对话”获取微信前 5 个对话</p>
              {!wechatInfo && (
                <p className="hint">请先打开微信，然后点击“并列对齐”。</p>
              )}
            </div>
          )}
          {ocrText && <OcrResult text={ocrText} />}
        </main>
      </div>
      <StatusBar
        wechatConnected={!!wechatInfo}
        flowStatus={flowStatus}
        conversationCount={conversations.length}
      />
    </WindowFrame>
  )
}
