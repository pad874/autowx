import type { Conversation } from '@shared/types'

interface ConversationListProps {
  conversations: Conversation[]
  selectedId: string | null
  onSelect: (id: string) => void
}

export default function ConversationList({ conversations, selectedId, onSelect }: ConversationListProps) {
  if (conversations.length === 0) {
    return (
      <div className="conv-list-empty">
        <p>暂无对话数据</p>
      </div>
    )
  }

  return (
    <ul className="conv-list">
      {conversations.map((conv) => (
        <li
          key={conv.id}
          className={`conv-item ${conv.id === selectedId ? 'selected' : ''}`}
          onClick={() => onSelect(conv.id)}
        >
          <div className="conv-avatar">
            <span className="conv-type-badge">
              {conv.type === 'group' ? '群' : '私'}
            </span>
          </div>
          <div className="conv-info">
            <div className="conv-name">
              {conv.name}
              {conv.unreadCount > 0 && (
                <span className="unread-badge">{conv.unreadCount}</span>
              )}
            </div>
            <div className="conv-preview">{conv.lastMessage}</div>
          </div>
        </li>
      ))}
    </ul>
  )
}
