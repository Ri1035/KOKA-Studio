import { useCallback, useRef, useState } from 'react'
import imageCompression from 'browser-image-compression'

interface CompressResult {
  blob: Blob
  url: string
  size: number
  width: number
  height: number
}

export default function ImageCompress() {
  const [source, setSource] = useState<{ url: string; size: number } | null>(null)
  const [result, setResult] = useState<CompressResult | null>(null)
  const [maxSizeMb, setMaxSizeMb] = useState(1)
  const [quality, setQuality] = useState(0.8)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleFile = useCallback((file: File) => {
    setError('')
    setResult(null)
    setSource({ url: URL.createObjectURL(file), size: file.size })
  }, [])

  const compress = useCallback(async () => {
    const fileInput = fileRef.current
    if (!fileInput?.files?.[0] || !source) return
    setWorking(true)
    setError('')
    try {
      const options = {
        maxSizeMB: maxSizeMb,
        maxWidthOrHeight: 4096,
        useWebWorker: true,
        initialQuality: quality,
      }
      const compressed = await imageCompression(fileInput.files[0], options)
      const url = URL.createObjectURL(compressed)
      const img = new Image()
      img.onload = () => {
        setResult({ blob: compressed, url, size: compressed.size, width: img.naturalWidth, height: img.naturalHeight })
        setWorking(false)
      }
      img.onerror = () => {
        setError('压缩结果解析失败')
        setWorking(false)
      }
      img.src = url
    } catch (err) {
      setError(err instanceof Error ? err.message : '压缩失败')
      setWorking(false)
    }
  }, [maxSizeMb, quality, source])

  const download = () => {
    if (!result) return
    const a = document.createElement('a')
    a.href = result.url
    a.download = `compressed_${Date.now()}.${result.blob.type.includes('png') ? 'png' : 'webp'}`
    a.click()
  }

  const saved = result && source ? ((1 - result.size / source.size) * 100).toFixed(1) : '0'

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
          {source ? '重新选择图片' : '选择图片'}
        </button>
        <p className="mt-2 text-xs text-gray-500">使用 Web Worker 本地压缩，图片不会上传。</p>
      </div>

      {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

      {source && (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="ic-max">
                最大体积：{maxSizeMb} MB
              </label>
              <input
                id="ic-max"
                type="range"
                min={0.1}
                max={5}
                step={0.1}
                value={maxSizeMb}
                onChange={(e) => setMaxSizeMb(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
            <div>
              <label className="mb-2 block text-sm font-bold" htmlFor="ic-quality">
                质量：{Math.round(quality * 100)}%
              </label>
              <input
                id="ic-quality"
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => void compress()}
            disabled={working}
            className="rounded border-2 border-black bg-blue-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-50"
          >
            {working ? '压缩中…' : '开始压缩'}
          </button>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded border-2 border-black bg-white p-3">
              <span className="mb-2 block text-sm font-bold">原图</span>
              <img src={source.url} alt="原图" className="max-h-52 rounded border border-black/10" />
              <p className="mt-2 text-sm font-bold text-gray-500">{(source.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
            <div className="rounded border-2 border-black bg-white p-3">
              <span className="mb-2 block text-sm font-bold">压缩后</span>
              {result ? (
                <>
                  <img src={result.url} alt="压缩结果" className="max-h-52 rounded border border-black/10" />
                  <p className="mt-2 text-sm font-bold text-gray-500">
                    {(result.size / 1024 / 1024).toFixed(2)} MB · {result.width}×{result.height}
                    <span className={Number(saved) >= 0 ? 'text-green-600' : 'text-red-600'}>（{saved}%）</span>
                  </p>
                </>
              ) : (
                <p className="flex h-52 items-center justify-center text-sm text-gray-400">等待压缩</p>
              )}
            </div>
          </div>

          {result && (
            <button
              type="button"
              onClick={download}
              className="rounded border-2 border-black bg-white px-4 py-2 text-sm font-bold transition-colors hover:bg-red-500 hover:text-white"
            >
              下载压缩图片
            </button>
          )}
        </>
      )}
    </div>
  )
}
