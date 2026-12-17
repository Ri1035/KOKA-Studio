import { useRef, useState, type DragEvent } from 'react'
import { ClipboardPaste, UploadCloud } from 'lucide-react'
import type { ModeId } from '../core/types'
import { acceptForMode, filterFilesForMode, formatChipsForMode } from '../utils/fileFilter'

interface Props {
  mode: ModeId
  onFiles: (files: File[]) => void
  onReject: (message: string) => void
}

const MODE_DESC: Partial<Record<ModeId, string>> = {
  dpi: '无损改写分辨率元数据，不重编码、零画质损失',
  gif: '保留动图帧率与循环，支持按强度或指定体积压缩',
  'remove-bg': '浏览器本地 AI 模型抠图，支持透明导出或背景替换',
}

export function DropZone({ mode, onFiles, onReject }: Props) {
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const formats = formatChipsForMode(mode)

  const handleList = (list: FileList | File[]) => {
    const { accepted, rejectedMessage } = filterFilesForMode(mode, list)
    if (rejectedMessage) onReject(rejectedMessage)
    if (accepted.length > 0) onFiles(accepted)
  }

  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
    handleList(e.dataTransfer.files)
  }

  return (
    <div className="stage-empty-wrap">
      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
      >
        <div className="dropzone-icon">
          <UploadCloud size={28} />
        </div>
        <div className="dropzone-title">拖拽图片到此处，或点击选择文件</div>
        <div className="dropzone-hint">
          {MODE_DESC[mode] ?? '单批最多 100 张并行处理 · 纯本地运算，图片绝不上传'}
        </div>
        <div className="dropzone-formats" aria-label="支持格式">
          {formats.map((f) => (
            <span key={f} className="format-pill">
              {f}
            </span>
          ))}
        </div>
        <div className="dropzone-shortcut">
          <ClipboardPaste size={13} />
          <span>
            支持全页任意处拖放，或按 <kbd>Ctrl+V</kbd> 直接粘贴剪贴板图片
          </span>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={acceptForMode(mode)}
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) handleList(e.target.files)
            e.target.value = ''
          }}
        />
      </div>
    </div>
  )
}
