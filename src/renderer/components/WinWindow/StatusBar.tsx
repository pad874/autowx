interface StatusBarProps {
  wechatConnected: boolean
  flowStatus: string
  conversationCount: number
}

export default function StatusBar({ wechatConnected, flowStatus, conversationCount }: StatusBarProps) {
  return (
    <div className="win-statusbar">
      <span className={`status-dot ${wechatConnected ? 'connected' : 'disconnected'}`} />
      <span>{wechatConnected ? '微信已连接' : '微信未连接'}</span>
      <span className="status-sep">|</span>
      <span>RPA: {flowStatus}</span>
      <span className="status-sep">|</span>
      <span>对话: {conversationCount}</span>
    </div>
  )
}
