import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Archive, Download, Grid3X3, Image as ImageIcon, LayoutGrid } from 'lucide-react'
import { blobToTransferFile, useWorkbenchTransfer } from '../../../../shared/workbenchTransfer'
import { saveBlob } from '../../utils/download'
import { zipBlobs } from '../../utils/zip'

interface SplitPiece {
  blob: Blob
  url: string
  index: number
  row: number
  col: number
}

interface Props {
  fallbackSrc?: string | null
  fallbackName?: string
}

/** 九宫格 / 自定义行列切图（支持逐张下载、打包 ZIP 或直接发送至拼图工坊） */
export function SplitPanel({ fallbackSrc, fallbackName }: Props) {
  const navigate = useNavigate()
  const sendToCollage = useWorkbenchTransfer((s) => s.sendToCollage)
  const sendManyToCollage = useWorkbenchTransfer((s) => s.sendManyToCollage)
  const [sourceUrl, setSourceUrl] = useState<string | null>(null)
  const [sourceOwned, setSourceOwned] = useState(false)
  const [fileName, setFileName] = useState('split')
  const [rows, setRows] = useState(3)
  const [cols, setCols] = useState(3)
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 })
  const [pieces, setPieces] = useState<SplitPiece[]>([])
  const [error, setError] = useState('')
  const [zipping, setZipping] = useState(false)

  const fileRef = useRef<HTMLInputElement>(null)
  const sourceRef = useRef<string | null>(null)
  const piecesRef = useRef<SplitPiece[]>([])

  const clearPieces = useCallback(() => {
    for (const p of piecesRef.current) URL.revokeObjectURL(p.url)
    piecesRef.current = []
    setPieces([])
  }, [])

  useEffect(() => {
    return () => {
      if (sourceOwned && sourceRef.current) URL.revokeObjectURL(sourceRef.current)
      for (const p of piecesRef.current) URL.revokeObjectURL(p.url)
    }
  }, [sourceOwned])

  const activeSrc = sourceUrl ?? fallbackSrc ?? null
  const activeName = sourceUrl ? fileName : (fallbackName?.replace(/\.[^.]+$/, '') || 'image')

  const loadBlobUrl = (file: File) => {
    setError('')
    clearPieces()
    const nextUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (sourceOwned && sourceRef.current) URL.revokeObjectURL(sourceRef.current)
      sourceRef.current = nextUrl
      setSourceOwned(true)
      setSourceUrl(nextUrl)
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight })
      setFileName(file.name.replace(/\.[^.]+$/, '') || 'image')
    }
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl)
      setError('图片解码失败，请更换文件')
    }
    img.src = nextUrl
  }

  const runSplit = () => {
    if (!activeSrc) return
    setError('')
    const img = new Image()
    img.onload = async () => {
      const r = Math.max(1, Math.min(10, rows))
      const c = Math.max(1, Math.min(10, cols))
      const pw = Math.floor(img.naturalWidth / c)
      const ph = Math.floor(img.naturalHeight / r)
      if (pw < 1 || ph < 1) {
        setError('分割行列过多，单块宽高不足 1 像素')
        return
      }
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight })
      clearPieces()
      const next: SplitPiece[] = []
      for (let i = 0; i < r; i++) {
        for (let j = 0; j < c; j++) {
          const canvas = document.createElement('canvas')
          canvas.width = pw
          canvas.height = ph
          const ctx = canvas.getContext('2d')
          if (!ctx) continue
          ctx.drawImage(img, j * pw, i * ph, pw, ph, 0, 0, pw, ph)
          const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'))
          if (!blob) continue
          next.push({
            blob,
            url: URL.createObjectURL(blob),
            index: i * c + j + 1,
            row: i + 1,
            col: j + 1,
          })
        }
      }
      piecesRef.current = next
      setPieces(next)
    }
    img.onerror = () => setError('图片读取失败')
    img.src = activeSrc
  }

  const downloadZip = async () => {
    if (pieces.length === 0) return
    setZipping(true)
    try {
      const blob = await zipBlobs(
        pieces.map((p) => ({
          name: `${activeName}_${String(p.index).padStart(2, '0')}.png`,
          blob: p.blob,
        })),
      )
      saveBlob(blob, `${activeName}-切图-${rows}x${cols}.zip`)
    } finally {
      setZipping(false)
    }
  }

  return (
    <div className="panel" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div className="input-row">
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) loadBlobUrl(f)
          }}
        />
        <button type="button" className="glossy-btn small" onClick={() => fileRef.current?.click()}>
          <ImageIcon size={14} /> {activeSrc ? '更换图片' : '选择图片'}
        </button>
        {activeSrc && (
          <span className="input-suffix">
            {activeName}
            {imgSize.w > 0 ? ` · ${imgSize.w}×${imgSize.h}` : ''}
          </span>
        )}
      </div>

      {activeSrc && (
        <div className="input-row" style={{ gap: 18 }}>
          <div className="field" style={{ minWidth: 140 }}>
            <span className="field-label">行数：{rows}</span>
            <input
              className="glass-range"
              type="range"
              min={1}
              max={10}
              value={rows}
              onChange={(e) => setRows(Number(e.target.value))}
            />
          </div>
          <div className="field" style={{ minWidth: 140 }}>
            <span className="field-label">列数：{cols}</span>
            <input
              className="glass-range"
              type="range"
              min={1}
              max={10}
              value={cols}
              onChange={(e) => setCols(Number(e.target.value))}
            />
          </div>
          <button type="button" className="glossy-btn small" onClick={runSplit}>
            <Grid3X3 size={14} /> 切分为 {rows * cols} 块
          </button>
          {pieces.length > 0 && (
            <>
              <button
                type="button"
                className="glossy-btn secondary small"
                disabled={zipping}
                onClick={() => void downloadZip()}
              >
                <Archive size={14} /> {zipping ? '打包中…' : '打包下载 ZIP'}
              </button>
              <button
                type="button"
                className="glossy-btn secondary small"
                onClick={() => {
                  sendManyToCollage(
                    pieces
                      .slice(0, 16)
                      .map((p) =>
                        blobToTransferFile(
                          p.blob,
                          `${activeName}_${String(p.index).padStart(2, '0')}.png`,
                        ),
                      ),
                  )
                  navigate('/collage')
                }}
              >
                <LayoutGrid size={14} /> {pieces.length > 16 ? '前 16 张发到拼图' : '全部发到拼图'}
              </button>
            </>
          )}
        </div>
      )}

      {error && <div className="task-error">{error}</div>}

      {pieces.length > 0 && (
        <div className="split-grid" style={{ gridTemplateColumns: `repeat(${Math.min(cols, 5)}, minmax(0, 1fr))` }}>
          {pieces.map((item) => {
            const tileName = `${activeName}_${String(item.index).padStart(2, '0')}.png`
            return (
              <div key={item.index} className="split-card">
                <img src={item.url} alt={`${item.row}x${item.col}`} />
                <div className="split-card-foot">
                  <span>
                    {item.row}×{item.col}
                  </span>
                  <div style={{ display: 'inline-flex', gap: 2 }}>
                    <button
                      type="button"
                      className="icon-btn"
                      title="发送到拼图"
                      onClick={() => {
                        sendToCollage(blobToTransferFile(item.blob, tileName))
                        navigate('/collage')
                      }}
                    >
                      <LayoutGrid size={12} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      title="下载此块"
                      onClick={() => saveBlob(item.blob, tileName)}
                    >
                      <Download size={13} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
