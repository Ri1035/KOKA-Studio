import { useCallback, useEffect, useRef, useState } from 'react'
import { Download, FolderInput, HardDrive, X } from 'lucide-react'
import {
  SOURCES,
  downloadModelToCache,
  downloadModelToDisk,
  fmtMB,
  getCachedSize,
  hasCachedModel,
  importModelFile,
} from '../core/model'

interface Props {
  open: boolean
  onClose: () => void
  onModelReady?: () => void
}

type SourceStatus = Record<string, { text: string; tone?: 'ok' | 'bad' }>

export function ModelModal({ open, onClose, onModelReady }: Props) {
  const [cached, setCached] = useState(false)
  const [cachedSize, setCachedSize] = useState(0)
  const [currentSource, setCurrentSource] = useState('—')
  const [srcState, setSrcState] = useState<SourceStatus>({})
  const [busy, setBusy] = useState(false)
  const [barProgress, setBarProgress] = useState<number | null>(null)
  const [logText, setLogText] = useState('不需要先放图片，可以直接预下载模型。')
  const fileRef = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    const ok = await hasCachedModel()
    const size = ok ? await getCachedSize() : 0
    setCached(ok)
    setCachedSize(size)
    setCurrentSource(ok ? '本地缓存' : '—')
  }, [])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.resolve().then(async () => {
      const ok = await hasCachedModel()
      const size = ok ? await getCachedSize() : 0
      if (cancelled) return
      setCached(ok)
      setCachedSize(size)
      setCurrentSource(ok ? '本地缓存' : '—')
    })
    return () => {
      cancelled = true
    }
  }, [open])

  if (!open) return null

  const runAction = async (fn: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await fn()
      onModelReady?.()
    } catch (e: unknown) {
      setLogText(`失败：${e instanceof Error ? e.message : String(e)}`)
      setBarProgress(null)
    } finally {
      setBusy(false)
      await refresh()
    }
  }

  const handleDownloadCache = () =>
    void runAction(async () => {
      setSrcState({})
      setBarProgress(0)
      setLogText('开始下载…')
      const r = await downloadModelToCache({
        onSource: (src) => {
          setCurrentSource(src.label)
          setSrcState((prev) => ({ ...prev, [src.id]: { text: '下载中…' } }))
        },
        onProgress: (p, got, tot, src) => {
          setBarProgress(p)
          setLogText(`下载中 ${fmtMB(got)} / ${fmtMB(tot)}（${src.label}）`)
        },
      })
      setBarProgress(1)
      setSrcState((prev) => ({ ...prev, [r.source.id]: { text: '完成', tone: 'ok' } }))
      setLogText(`已存入浏览器缓存（${fmtMB(r.bytes.byteLength)}），来源：${r.source.label}`)
    })

  const handleDownloadDisk = () =>
    void runAction(async () => {
      setBarProgress(0)
      setLogText('开始下载（完成后自动保存至磁盘并缓存）…')
      await downloadModelToDisk({
        onSource: (src) => {
          setCurrentSource(src.label)
          setSrcState((prev) => ({ ...prev, [src.id]: { text: '下载中…' } }))
        },
        onProgress: (p, got, tot, src) => {
          setBarProgress(p)
          setLogText(`下载中 ${fmtMB(got)} / ${fmtMB(tot)}（${src.label}）`)
        },
      })
      setBarProgress(1)
      setLogText('已触发保存到磁盘，同时写入了浏览器缓存。')
    })

  const handleImportFile = (file: File | undefined) => {
    if (!file) return
    void runAction(async () => {
      setBarProgress(0)
      setLogText('读取本地模型文件…')
      await importModelFile(file, {
        onProgress: (p) => setBarProgress(p),
      })
      setBarProgress(1)
      setLogText(`已导入并缓存（${fmtMB(file.size)}）`)
    })
  }

  return (
    <div
      className="ks-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="AI 消除模型管理"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose()
      }}
    >
      <div className="ks-modal eraser-modal">
        <button
          type="button"
          className="ks-modal-close"
          onClick={onClose}
          disabled={busy}
          aria-label="关闭"
        >
          <X size={16} />
        </button>

        <h3 className="eraser-modal-title">LaMa 精细消除模型（约 198 MB）</h3>
        <div className="eraser-modal-kvs">
          <div className="eraser-kv">
            <span>缓存状态</span>
            <strong>{cached ? '已缓存（推理直接用）' : '未下载'}</strong>
          </div>
          <div className="eraser-kv">
            <span>缓存大小</span>
            <strong>{cached && cachedSize ? fmtMB(cachedSize) : '—'}</strong>
          </div>
          <div className="eraser-kv">
            <span>当前来源</span>
            <strong>{currentSource}</strong>
          </div>
        </div>

        <div className="eraser-src-list">
          {SOURCES.map((s) => {
            const st = srcState[s.id]
            return (
              <div key={s.id} className="eraser-src-row">
                <span>{s.label}</span>
                <span className={`eraser-src-status ${st?.tone ?? ''}`}>{st?.text ?? '待用'}</span>
              </div>
            )
          })}
        </div>

        {barProgress !== null && (
          <div className="eraser-mbar">
            <div className="eraser-mbar-fill" style={{ width: `${Math.round(barProgress * 100)}%` }} />
          </div>
        )}
        <p className="eraser-mlog">{logText}</p>

        <div className="eraser-modal-actions">
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
          >
            <FolderInput size={14} /> 导入本地 ONNX
          </button>
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            disabled={busy}
            onClick={handleDownloadDisk}
          >
            <HardDrive size={14} /> 下载到磁盘
          </button>
          <button
            type="button"
            className="apple-btn apple-btn-primary apple-btn-sm"
            disabled={busy}
            onClick={handleDownloadCache}
          >
            <Download size={14} /> 存入浏览器缓存
          </button>
        </div>

        <input
          ref={fileRef}
          type="file"
          accept=".onnx,application/octet-stream"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            handleImportFile(f)
          }}
        />
      </div>
    </div>
  )
}
