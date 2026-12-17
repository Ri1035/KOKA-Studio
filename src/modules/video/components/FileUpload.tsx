import { useRef, useState, useCallback, type DragEvent, type ChangeEvent } from 'react'
import { FileVideo, UploadCloud, X } from 'lucide-react'
import { formatFileSize } from '../lib/utils'

interface FileUploadProps {
  accept?: string
  multiple?: boolean
  onFilesSelected: (files: File[]) => void
  selectedFiles?: File[]
  onRemove?: (index: number) => void
  label?: string
  sublabel?: string
}

export default function FileUpload({
  accept = '*',
  multiple = false,
  onFilesSelected,
  selectedFiles = [],
  onRemove,
  label,
  sublabel,
}: FileUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const handleDrop = useCallback(
    (e: DragEvent) => {
      e.preventDefault()
      setDragging(false)
      const files = Array.from(e.dataTransfer.files)
      if (files.length > 0) onFilesSelected(files)
    },
    [onFilesSelected],
  )

  const handleChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || [])
    if (files.length > 0) onFilesSelected(files)
    e.target.value = ''
  }

  return (
    <div className="w-full">
      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return
          setDragging(false)
        }}
        onDrop={handleDrop}
        className="relative rounded-2xl p-9 text-center cursor-pointer transition-all duration-150"
        style={{
          border: `1.5px dashed ${dragging ? 'var(--ks-accent)' : 'rgba(0, 113, 227, 0.32)'}`,
          background: dragging ? 'var(--ks-accent-soft)' : '#f8fafd',
        }}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={handleChange}
          className="hidden"
        />
        <div
          style={{
            width: 46,
            height: 46,
            margin: '0 auto 10px',
            borderRadius: 14,
            background: 'var(--ks-bg-elevated)',
            border: '1px solid var(--ks-border)',
            color: 'var(--ks-accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <UploadCloud size={22} />
        </div>
        <p className="text-sm font-semibold" style={{ color: 'var(--ks-text)', margin: 0 }}>
          {label || '点击或拖拽文件到这里'}
        </p>
        <p className="text-xs mt-1" style={{ color: 'var(--ks-text-secondary)', marginBottom: 0 }}>
          {sublabel || '所有处理均在浏览器本地完成，文件绝不上传'}
        </p>
      </div>

      {selectedFiles.length > 0 && (
        <div className="mt-4 space-y-2">
          {selectedFiles.map((file, i) => (
            <div
              key={`${file.name}-${i}`}
              className="flex items-center justify-between rounded-xl px-4 py-3 animate-fade-in"
              style={{ background: 'var(--ks-bg-subtle)', border: '1px solid var(--ks-border)' }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <FileVideo size={18} style={{ color: 'var(--ks-accent)', flexShrink: 0 }} />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate max-w-[260px]" style={{ margin: 0 }}>
                    {file.name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--ks-text-secondary)', margin: 0 }}>
                    {formatFileSize(file.size)}
                  </p>
                </div>
              </div>
              {onRemove && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemove(i)
                  }}
                  style={{ color: 'var(--ks-text-tertiary)', padding: 4 }}
                  title="移除"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
