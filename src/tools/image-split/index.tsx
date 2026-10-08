import { useCallback, useEffect, useRef, useState } from 'react'

interface SplitItem {
  dataUrl: string
  index: number
  row: number
  col: number
}

export default function ImageSplit() {
  const [source, setSource] = useState('')
  const [rows, setRows] = useState(2)
  const [cols, setCols] = useState(3)
  const [items, setItems] = useState<SplitItem[]>([])
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [fileName, setFileName] = useState('image')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const sourceRef = useRef(source)

  useEffect(() => {
    sourceRef.current = source
  }, [source])

  const handleFile = useCallback((file: File) => {
    setError('')
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '')
      const img = new Image()
      img.onload = () => {
        setSize({ width: img.naturalWidth, height: img.naturalHeight })
        setFileName(file.name.replace(/\.[^.]+$/, ''))
        setSource(dataUrl)
      }
      img.onerror = () => setError('图片解析失败，请更换文件')
      img.src = dataUrl
    }
    reader.onerror = () => setError('读取文件失败')
    reader.readAsDataURL(file)
  }, [])

  const split = useCallback(() => {
    if (!sourceRef.current) return
    const img = new Image()
    img.onload = () => {
      const r = Math.max(1, Math.min(10, rows))
      const c = Math.max(1, Math.min(10, cols))
      const pieceW = Math.floor(img.naturalWidth / c)
      const pieceH = Math.floor(img.naturalHeight / r)
      if (pieceW < 1 || pieceH < 1) {
        setError('分割数量过大，请减少行或列数')
        return
      }
      const list: SplitItem[] = []
      for (let i = 0; i < r; i++) {
        for (let j = 0; j < c; j++) {
          const canvas = document.createElement('canvas')
          canvas.width = pieceW
          canvas.height = pieceH
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          ctx.drawImage(img, j * pieceW, i * pieceH, pieceW, pieceH, 0, 0, pieceW, pieceH)
          list.push({ dataUrl: canvas.toDataURL('image/png'), index: i * c + j + 1, row: i + 1, col: j + 1 })
        }
      }
      setItems(list)
    }
    img.src = sourceRef.current
  }, [rows, cols])

  const downloadOne = (item: SplitItem) => {
    const a = document.createElement('a')
    a.href = item.dataUrl
    a.download = `${fileName}_${String(item.index).padStart(2, '0')}.png`
    a.click()
  }

  const downloadAll = () => {
    items.forEach((item, i) => {
      setTimeout(() => downloadOne(item), i * 150)
    })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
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
        {source && (
          <span className="text-sm text-gray-500">
            原图 {size.width} × {size.height}
          </span>
        )}
      </div>

      {source && (
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <label className="mb-1 block text-sm font-bold" htmlFor="split-rows">
              行数：{rows}
            </label>
            <input
              id="split-rows"
              type="range"
              min={1}
              max={10}
              value={rows}
              onChange={(e) => setRows(Number(e.target.value))}
              className="w-40 accent-blue-600"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold" htmlFor="split-cols">
              列数：{cols}
            </label>
            <input
              id="split-cols"
              type="range"
              min={1}
              max={10}
              value={cols}
              onChange={(e) => setCols(Number(e.target.value))}
              className="w-40 accent-blue-600"
            />
          </div>
          <button
            type="button"
            onClick={split}
            className="rounded border-2 border-black bg-blue-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-black"
          >
            分割（{rows} × {cols} = {rows * cols} 块）
          </button>
          {items.length > 0 && (
            <button
              type="button"
              onClick={downloadAll}
              className="rounded border-2 border-black bg-white px-4 py-2 text-sm font-bold transition-colors hover:bg-red-500 hover:text-white"
            >
              下载全部
            </button>
          )}
        </div>
      )}

      {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

      {items.length > 0 && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">分割结果（{items.length} 块）</span>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {items.map((item) => (
              <div key={item.index} className="group relative rounded border-2 border-black bg-white p-2">
                <img src={item.dataUrl} alt={`分块 ${item.index}`} className="w-full rounded border border-black/10" />
                <p className="mt-1 text-center text-xs font-bold text-gray-500">
                  {item.row}×{item.col}
                </p>
                <button
                  type="button"
                  onClick={() => downloadOne(item)}
                  className="absolute inset-0 flex items-center justify-center bg-black/60 text-sm font-bold text-white opacity-0 transition-opacity group-hover:opacity-100"
                >
                  下载
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
