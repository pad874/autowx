import type { Conversation } from '@shared/types'

interface MessageViewProps {
  conversation: Conversation
  loading: boolean
  onRefresh: () => void
}

export default function MessageView({ conversation, loading, onRefresh }: MessageViewProps) {
  return (
    <div className="message-view">
      <div className="message-header">
        <h2>{conversation.name}</h2>
        <span className="conv-type-label">
          {conversation.type === 'group' ? '群聊' : '私聊'}
        </span>
        <div className="message-actions">
          <button className="btn-secondary" disabled={loading} onClick={onRefresh}>
            {loading ? '识别中...' : '刷新消息 OCR'}
          </button>
        </div>
      </div>
      <div className="message-list">
        {loading ? (
          <div className="message-empty">
            <p>正在识别消息区...</p>
          </div>
        ) : conversation.messages.length === 0 ? (
          <div className="message-empty">
            <p>未识别到消息内容</p>
          </div>
        ) : (
          conversation.messages.map((msg) => (
            <div key={msg.id} className={`message-bubble ${msg.sender === 'me' ? 'sent' : 'received'}`}>
              <span className="message-sender">{msg.sender}</span>
              <p className="message-content">{msg.content}</p>
              <span className="message-time">
                {new Date(msg.timestamp).toLocaleTimeString()}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
