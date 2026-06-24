interface OcrResultProps {
  text: string
}

export default function OcrResult({ text }: OcrResultProps) {
  return (
    <div className="ocr-result">
      <h4>OCR 识别结果</h4>
      <pre className="ocr-text">{text}</pre>
    </div>
  )
}
