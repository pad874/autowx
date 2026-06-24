interface RunButtonProps {
  loading: boolean
  manualLoading: boolean
  onRun: () => void
  onOcr: () => void
  onManualChat: () => void
}

export default function RunButton({ loading, manualLoading, onRun, onOcr, onManualChat }: RunButtonProps) {
  const disabled = loading || manualLoading

  return (
    <div className="run-buttons">
      <button className="btn-primary" disabled={disabled} onClick={onRun}>
        {loading ? '识别中...' : '识别前 5 对话'}
      </button>
      <button className="btn-secondary" disabled={disabled} onClick={onManualChat}>
        {manualLoading ? '等待微信...' : '手动识别当前聊天'}
      </button>
      <button className="btn-secondary" disabled={disabled} onClick={onOcr}>
        OCR 截图
      </button>
    </div>
  )
}
