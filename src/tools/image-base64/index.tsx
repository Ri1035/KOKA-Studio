import { useCallback, useRef, useState } from 'react'
import CopyButton from '../../components/CopyButton'

interface ImageInfo {
  dataUrl: string
  base64: string
  fileName: string
  size: number
  width: number
  height: number
}

export default function ImageBase64() {
  const [info, setInfo] = useState<ImageInfo | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback((file: File) => {
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '')
      const img = new Image()
      img.onload = () => {
        setInfo({
          dataUrl,
          base64: dataUrl.split(',')[1] ?? '',
          fileName: file.name,
          size: file.size,
          width: img.naturalWidth,
          height: img.naturalHeight,
        })
      }
      img.onerror = () => setError('图片解析失败，请更换文件')
      img.src = dataUrl
    }
    reader.onerror = () => setError('读取文件失败')
    reader.readAsDataURL(file)
  }, [])

  const download = () => {
    if (!info) return
    const a = document.createElement('a')
    a.href = info.dataUrl
    a.download = `${info.fileName.replace(/\.[^.]+$/, '')}.txt`
    a.click()
  }

  return (
    <div className="space-y-5">
      <div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="rounded border-2 border-black bg-black px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-600"
        >
          选择图片
        </button>
        <p className="mt-2 text-xs text-gray-500">转换完全在本地浏览器完成，图片不会上传。</p>
      </div>

      {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

      {info && (
        <>
          <div className="flex flex-wrap items-start gap-4">
            <img src={info.dataUrl} alt="预览" className="max-h-40 rounded border-2 border-black" />
            <div className="min-w-0 flex-1 text-sm">
              <p className="font-bold">{info.fileName}</p>
              <p className="mt-1 text-gray-500">
                尺寸 {info.width} × {info.height} · 原文件 {(info.size / 1024).toFixed(1)} KB · Base64 长度{' '}
                {info.base64.length.toLocaleString()} 字符
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <CopyButton text={info.base64} label="复制 Base64" />
            <CopyButton text={info.dataUrl} label="复制完整 data URL" />
            <button
              type="button"
              onClick={download}
              className="rounded border-2 border-black bg-white px-3 py-1.5 text-sm font-bold transition-colors hover:bg-blue-600 hover:text-white"
            >
              下载为 .txt
            </button>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold">data URL（可直接用于 img 标签 src）</span>
            </div>
            <pre className="max-h-48 overflow-auto rounded border-2 border-black bg-black p-3 font-mono text-xs leading-relaxed text-white">
              {info.dataUrl}
            </pre>
          </div>
        </>
      )}
    </div>
  )
}
