import React from 'react'

interface WindowFrameProps {
  title: string
  onAlign?: () => void
  children: React.ReactNode
}

export default function WindowFrame({ title, onAlign, children }: WindowFrameProps) {
  return (
    <div className="win-frame">
      <div className="win-titlebar">
        <div className="titlebar-left">
          <span className="titlebar-icon">WX</span>
          <span className="titlebar-title">{title}</span>
        </div>
        <div className="titlebar-center" />
        <div className="titlebar-right">
          {onAlign && (
            <button className="titlebar-btn align-btn" onClick={onAlign} title="并列对齐微信窗口">
              对齐
            </button>
          )}
          <button className="titlebar-btn minimize" onClick={() => window.api.minimizeWindow()} title="最小化">
            -
          </button>
          <button className="titlebar-btn maximize" onClick={() => window.api.maximizeWindow()} title="最大化">
            □
          </button>
          <button className="titlebar-btn close" onClick={() => window.api.closeWindow()} title="关闭">
            ×
          </button>
        </div>
      </div>
      <div className="win-body">{children}</div>
    </div>
  )
}
