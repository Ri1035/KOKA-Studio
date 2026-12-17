import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react'
import { useNavigate } from 'react-router'
import {
  Cpu,
  Download,
  Eraser,
  Eye,
  FolderOpen,
  ImagePlus,
  LayoutGrid,
  Maximize2,
  Redo2,
  Send,
  Sparkles,
  Undo2,
  Upload,
  UploadCloud,
} from 'lucide-react'
import {
  createSharedAssetFromFile,
  listSharedAssets,
  removeSharedAsset,
} from '../../shared/assetStore'
import { useGlobalFileDrop } from '../../shared/useGlobalFileDrop'
import { useWorkbenchTransfer } from '../../shared/workbenchTransfer'
import type { AssetItem } from '../collage/types'
import { ModelModal } from './components/ModelModal'
import { eraserKvGet, eraserKvSet } from './core/kvStore'
import { hasCachedModel } from './core/model'
import type {
  EraserEngine,
  EraserHistorySnapshot,
  EraserRect,
  EraserSticker,
  EraserTool,
} from './types'
import { runEraserInpaint } from './workers/eraserClient'
import './eraser.css'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const newUid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `id_${Math.random().toString(36).slice(2)}`

interface LoadedAsset {
  item: AssetItem
  img: HTMLImageElement
}

type DragState =
  | { mode: 'pan'; sx: number; sy: number; ox: number; oy: number }
  | { mode: 'new'; x0: number; y0: number; x1: number; y1: number }
  | { mode: 'rmove'; idx: number; dx: number; dy: number }
  | { mode: 'smove'; idx: number; dx: number; dy: number }
  | { mode: 'scale'; idx: number; d0: number; w0: number; h0: number }
  | { mode: 'rotate'; idx: number; a0: number; rot0: number }

export default function EraserPage() {
  const navigate = useNavigate()
  const consumeEraserFile = useWorkbenchTransfer((s) => s.consumeEraserFile)
  const sendToCollage = useWorkbenchTransfer((s) => s.sendToCollage)
  const sendToPhoto = useWorkbenchTransfer((s) => s.sendToPhoto)

  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const assetFilesRef = useRef<HTMLInputElement>(null)
  const assetDirRef = useRef<HTMLInputElement>(null)

  // 高频画布与像素状态放在 ref 中，拖拽/缩放零卡顿
  const stateRef = useRef<{
    name: string
    data: Uint8ClampedArray | null
    orig: Uint8ClampedArray | null
    w: number
    h: number
    srcCanvas: HTMLCanvasElement | null
    origCanvas: HTMLCanvasElement | null
    scale: number
    ox: number
    oy: number
    dpr: number
    showOrig: boolean
    drag: DragState | null
    previewRect: EraserRect | null
    assets: Map<string, LoadedAsset>
    checkerPattern: CanvasPattern | null
    checkerCell: number
    spaceDown: boolean
  }>({
    name: 'image',
    data: null,
    orig: null,
    w: 0,
    h: 0,
    srcCanvas: null,
    origCanvas: null,
    scale: 1,
    ox: 0,
    oy: 0,
    dpr: 1,
    showOrig: false,
    drag: null,
    previewRect: null,
    assets: new Map(),
    checkerPattern: null,
    checkerCell: 0,
    spaceDown: false,
  })

  const [tool, setTool] = useState<EraserTool>('box')
  const [engine, setEngine] = useState<EraserEngine>('ai')
  const [grow, setGrow] = useState(6)
  const [rects, setRects] = useState<EraserRect[]>([])
  const [selRect, setSelRect] = useState(-1)
  const [stickers, setStickers] = useState<EraserSticker[]>([])
  const [selSticker, setSelSticker] = useState(-1)
  const [history, setHistory] = useState<EraserHistorySnapshot[]>([])
  const [future, setFuture] = useState<EraserHistorySnapshot[]>([])
  const [assetList, setAssetList] = useState<AssetItem[]>([])
  const [docDims, setDocDims] = useState<{ w: number; h: number } | null>(null)
  const [infoText, setInfoText] = useState('未载入图片')
  const [busyText, setBusyText] = useState<string | null>(null)
  const [busyProgress, setBusyProgress] = useState(0)
  const [modelOpen, setModelOpen] = useState(false)
  const [modelCached, setModelCached] = useState(false)
  const [cursorStyle, setCursorStyle] = useState('crosshair')

  const saveTimerRef = useRef<number | null>(null)

  const syncRefsAndRedraw = useCallback(
    (
      nextRects: EraserRect[],
      nextSelRect: number,
      nextStickers: EraserSticker[],
      nextSelSticker: number,
      nextTool: EraserTool,
    ) => {
      const canvas = canvasRef.current
      const ctx = canvas?.getContext('2d')
      const s = stateRef.current
      if (!canvas || !ctx) return

      const cw = canvas.width / s.dpr
      const ch = canvas.height / s.dpr
      ctx.setTransform(s.dpr, 0, 0, s.dpr, 0, 0)
      ctx.clearRect(0, 0, cw, ch)
      if (!s.w || !s.srcCanvas || !s.origCanvas) return

      ctx.save()
      ctx.translate(s.ox, s.oy)
      ctx.scale(s.scale, s.scale)

      const cell = Math.max(4, Math.round(8 / s.scale))
      if (!s.checkerPattern || s.checkerCell !== cell) {
        const tile = document.createElement('canvas')
        tile.width = tile.height = cell * 2
        const tCtx = tile.getContext('2d')
        if (tCtx) {
          tCtx.fillStyle = '#ffffff'
          tCtx.fillRect(0, 0, cell * 2, cell * 2)
          tCtx.fillStyle = '#e8e8ed'
          tCtx.fillRect(0, 0, cell, cell)
          tCtx.fillRect(cell, cell, cell, cell)
          s.checkerPattern = ctx.createPattern(tile, 'repeat')
          s.checkerCell = cell
        }
      }
      if (s.checkerPattern) {
        ctx.fillStyle = s.checkerPattern
        ctx.fillRect(0, 0, s.w, s.h)
      }

      ctx.imageSmoothingEnabled = s.scale < 1
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(s.showOrig ? s.origCanvas : s.srcCanvas, 0, 0, s.w, s.h)

      if (!s.showOrig) {
        for (const stk of nextStickers.slice().sort((a, b) => a.z - b.z)) {
          const loaded = s.assets.get(stk.assetId)
          if (loaded?.img.complete) {
            ctx.save()
            ctx.translate(stk.x, stk.y)
            ctx.rotate(stk.rot)
            ctx.globalAlpha = stk.opacity ?? 1
            ctx.drawImage(loaded.img, -stk.w / 2, -stk.h / 2, stk.w, stk.h)
            ctx.restore()
          }
        }
      }

      ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)'
      ctx.lineWidth = 1 / s.scale
      ctx.strokeRect(0, 0, s.w, s.h)

      nextRects.forEach((r, i) => {
        const on = nextTool === 'box' && i === nextSelRect
        ctx.fillStyle = on ? 'rgba(0, 113, 227, 0.18)' : 'rgba(0, 113, 227, 0.10)'
        ctx.fillRect(r.x, r.y, r.w, r.h)
        ctx.setLineDash(on ? [] : [6 / s.scale, 4 / s.scale])
        ctx.lineWidth = (on ? 2 : 1.5) / s.scale
        ctx.strokeStyle = '#0071e3'
        ctx.strokeRect(r.x, r.y, r.w, r.h)
        ctx.setLineDash([])

        const fs = 12 / s.scale
        ctx.font = `600 ${fs}px -apple-system, "PingFang SC", sans-serif`
        const label = String(i + 1)
        const tw = ctx.measureText(label).width
        ctx.fillStyle = '#0071e3'
        ctx.fillRect(r.x, Math.max(0, r.y - fs * 1.35), tw + fs * 0.6, fs * 1.35)
        ctx.fillStyle = '#ffffff'
        ctx.fillText(label, r.x + fs * 0.3, Math.max(fs * 0.9, r.y - fs * 0.32))
      })

      if (s.previewRect) {
        const pr = s.previewRect
        ctx.setLineDash([6 / s.scale, 4 / s.scale])
        ctx.lineWidth = 1.5 / s.scale
        ctx.strokeStyle = '#0071e3'
        ctx.strokeRect(pr.x, pr.y, pr.w, pr.h)
        ctx.setLineDash([])
      }

      if (nextTool === 'sticker' && nextSelSticker >= 0) {
        const stk = nextStickers[nextSelSticker]
        if (stk) {
          const hw = stk.w / 2
          const hh = stk.h / 2
          ctx.save()
          ctx.translate(stk.x, stk.y)
          ctx.rotate(stk.rot)
          ctx.strokeStyle = '#0071e3'
          ctx.lineWidth = 1.6 / s.scale
          ctx.setLineDash([5 / s.scale, 3 / s.scale])
          ctx.strokeRect(-hw, -hh, stk.w, stk.h)
          ctx.setLineDash([])
          const hs = 4.5 / s.scale
          ctx.fillStyle = '#ffffff'
          ctx.strokeStyle = '#0071e3'
          ctx.lineWidth = 1.4 / s.scale
          for (const [hx, hy] of [
            [-hw, -hh],
            [hw, -hh],
            [-hw, hh],
            [hw, hh],
          ]) {
            ctx.beginPath()
            ctx.rect(hx - hs, hy - hs, hs * 2, hs * 2)
            ctx.fill()
            ctx.stroke()
          }
          const ry = -hh - 26 / s.scale
          ctx.beginPath()
          ctx.moveTo(0, -hh)
          ctx.lineTo(0, ry)
          ctx.strokeStyle = '#0071e3'
          ctx.lineWidth = 1.2 / s.scale
          ctx.stroke()
          ctx.beginPath()
          ctx.arc(0, ry, 5 / s.scale, 0, Math.PI * 2)
          ctx.fillStyle = '#0071e3'
          ctx.fill()
          ctx.restore()
        }
      }

      ctx.restore()
    },
    [],
  )

  useEffect(() => {
    syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
  }, [rects, selRect, stickers, selSticker, tool, syncRefsAndRedraw])

  const fitView = useCallback(() => {
    const stage = stageRef.current
    const s = stateRef.current
    if (!stage || !s.w) return
    const r = stage.getBoundingClientRect()
    const pad = 28
    const scale = Math.min((r.width - pad * 2) / s.w, (r.height - pad * 2) / s.h, 4)
    s.scale = scale > 0 ? scale : 1
    s.ox = (r.width - s.w * s.scale) / 2
    s.oy = (r.height - s.h * s.scale) / 2
    syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
  }, [rects, selRect, stickers, selSticker, tool, syncRefsAndRedraw])

  const resizeCanvas = useCallback(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return
    const r = stage.getBoundingClientRect()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    stateRef.current.dpr = dpr
    canvas.width = Math.max(1, Math.round(r.width * dpr))
    canvas.height = Math.max(1, Math.round(r.height * dpr))
    syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
  }, [rects, selRect, stickers, selSticker, tool, syncRefsAndRedraw])

  useEffect(() => {
    resizeCanvas()
    window.addEventListener('resize', resizeCanvas)
    return () => window.removeEventListener('resize', resizeCanvas)
  }, [resizeCanvas])

  const scheduleSave = useCallback(
    (nextStickers?: EraserSticker[], nextTool?: EraserTool) => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
      saveTimerRef.current = window.setTimeout(() => {
        void (async () => {
          const s = stateRef.current
          if (s.w && s.data) {
            const c = document.createElement('canvas')
            c.width = s.w
            c.height = s.h
            const cCtx = c.getContext('2d')
            if (cCtx) {
              cCtx.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.w, s.h), 0, 0)
              const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'))
              if (blob) await eraserKvSet('doc', { name: s.name, blob })
            }
          }
          await eraserKvSet('stickers', nextStickers ?? stickers)
          await eraserKvSet('tool', nextTool ?? tool)
        })()
      }, 600)
    },
    [stickers, tool],
  )

  const loadBitmap = useCallback(
    async (bmp: ImageBitmap, fileName: string, persist = true) => {
      const c = document.createElement('canvas')
      c.width = bmp.width
      c.height = bmp.height
      const ctx = c.getContext('2d', { willReadFrequently: true })
      if (!ctx) return
      ctx.drawImage(bmp, 0, 0)
      const data = new Uint8ClampedArray(ctx.getImageData(0, 0, c.width, c.height).data)

      const origC = document.createElement('canvas')
      origC.width = c.width
      origC.height = c.height
      origC.getContext('2d')?.drawImage(c, 0, 0)

      const s = stateRef.current
      s.data = data
      s.orig = new Uint8ClampedArray(data)
      s.w = c.width
      s.h = c.height
      s.name = (fileName || 'image').replace(/\.[^.]+$/, '')
      s.srcCanvas = c
      s.origCanvas = origC

      const stage = stageRef.current
      if (stage) {
        const r = stage.getBoundingClientRect()
        const pad = 28
        const scale = Math.min((r.width - pad * 2) / c.width, (r.height - pad * 2) / c.height, 4)
        s.scale = scale > 0 ? scale : 1
        s.ox = (r.width - c.width * s.scale) / 2
        s.oy = (r.height - c.height * s.scale) / 2
      }

      setRects([])
      setSelRect(-1)
      setSelSticker(-1)
      setHistory([])
      setFuture([])
      setDocDims({ w: c.width, h: c.height })
      setInfoText(`${c.width}×${c.height}`)
      syncRefsAndRedraw([], -1, stickers, -1, tool)
      if (persist) scheduleSave(stickers, tool)
    },
    [stickers, tool, scheduleSave, syncRefsAndRedraw],
  )

  const loadFile = useCallback(
    async (file: File) => {
      if (!file || (!/^image\//.test(file.type) && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name))) {
        return
      }
      setBusyText('读取图片中')
      setBusyProgress(0)
      try {
        const bmp = await createImageBitmap(file)
        try {
          await loadBitmap(bmp, file.name)
        } finally {
          bmp.close()
        }
      } catch (err: unknown) {
        alert(`图片读取失败：${err instanceof Error ? err.message : String(err)}`)
      } finally {
        setBusyText(null)
      }
    },
    [loadBitmap],
  )

  const reloadAssets = useCallback(async () => {
    const items = await listSharedAssets()
    const nextMap = new Map<string, LoadedAsset>()
    for (const item of items) {
      const prev = stateRef.current.assets.get(item.id)
      if (prev && prev.item.blob === item.blob) {
        nextMap.set(item.id, prev)
        continue
      }
      const url = URL.createObjectURL(item.blob)
      const img = new Image()
      img.src = url
      try {
        await img.decode()
      } catch {
        /* ignore */
      }
      nextMap.set(item.id, { item, img })
    }
    for (const [id, old] of stateRef.current.assets) {
      if (!nextMap.has(id)) URL.revokeObjectURL(old.img.src)
    }
    stateRef.current.assets = nextMap
    setAssetList(items)
    syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
  }, [rects, selRect, stickers, selSticker, tool, syncRefsAndRedraw])

  // 初始化恢复共享素材库、缓存文档、来自其他工坊流转的图片、模型状态
  useEffect(() => {
    let active = true
    const st = stateRef.current
    void (async () => {
      await reloadAssets()
      const ok = await hasCachedModel()
      if (active) setModelCached(ok)

      const handoff = consumeEraserFile()
      if (handoff && active) {
        await loadFile(handoff)
        return
      }

      const savedDoc = await eraserKvGet<{ name: string; blob: Blob }>('doc')
      const savedStickers = await eraserKvGet<EraserSticker[]>('stickers')
      const savedTool = await eraserKvGet<EraserTool>('tool')
      if (!active) return
      if (Array.isArray(savedStickers)) setStickers(savedStickers)
      if (savedTool === 'box' || savedTool === 'sticker') setTool(savedTool)
      if (savedDoc?.blob) {
        try {
          const bmp = await createImageBitmap(savedDoc.blob)
          await loadBitmap(bmp, savedDoc.name || 'restored', false)
          bmp.close()
        } catch {
          /* ignore */
        }
      }
    })()
    return () => {
      active = false
      for (const a of st.assets.values()) URL.revokeObjectURL(a.img.src)
      st.assets.clear()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const repaintFromData = (data: Uint8ClampedArray) => {
    const s = stateRef.current
    s.data = data
    if (!s.srcCanvas) return
    const ctx = s.srcCanvas.getContext('2d', { willReadFrequently: true })
    ctx?.putImageData(new ImageData(new Uint8ClampedArray(data), s.w, s.h), 0, 0)
  }

  const pushHistorySnapshot = () => {
    const s = stateRef.current
    if (!s.data) return
    const snap: EraserHistorySnapshot = {
      data: new Uint8ClampedArray(s.data),
      rects: rects.map((r) => ({ ...r })),
      stickers: stickers.map((stk) => ({ ...stk })),
    }
    setHistory((prev) => [...prev.slice(-5), snap])
    setFuture([])
  }

  const undo = useCallback(() => {
    if (history.length === 0 || busyText || !stateRef.current.data) return
    const curSnap: EraserHistorySnapshot = {
      data: new Uint8ClampedArray(stateRef.current.data),
      rects: rects.map((r) => ({ ...r })),
      stickers: stickers.map((stk) => ({ ...stk })),
    }
    const prev = history[history.length - 1]
    setHistory((h) => h.slice(0, -1))
    setFuture((f) => [...f, curSnap])
    repaintFromData(prev.data)
    setRects(prev.rects)
    setStickers(prev.stickers)
    setSelRect(-1)
    setSelSticker(-1)
    scheduleSave(prev.stickers, tool)
  }, [history, busyText, rects, stickers, tool, scheduleSave])

  const redo = useCallback(() => {
    if (future.length === 0 || busyText || !stateRef.current.data) return
    const curSnap: EraserHistorySnapshot = {
      data: new Uint8ClampedArray(stateRef.current.data),
      rects: rects.map((r) => ({ ...r })),
      stickers: stickers.map((stk) => ({ ...stk })),
    }
    const next = future[future.length - 1]
    setFuture((f) => f.slice(0, -1))
    setHistory((h) => [...h, curSnap])
    repaintFromData(next.data)
    setRects(next.rects)
    setStickers(next.stickers)
    setSelRect(-1)
    setSelSticker(-1)
    scheduleSave(next.stickers, tool)
  }, [future, busyText, rects, stickers, tool, scheduleSave])

  const runErase = async () => {
    const s = stateRef.current
    if (!s.data || rects.length === 0 || busyText) return
    pushHistorySnapshot()
    const rectsCopy = rects.map((r) => ({ ...r }))
    setBusyText('准备消除…')
    setBusyProgress(0)
    const t0 = performance.now()
    try {
      const out = await runEraserInpaint({
        engine,
        width: s.w,
        height: s.h,
        grow,
        rects: rectsCopy,
        data: s.data,
        onProgress: (p, label) => {
          setBusyText(label || '处理中…')
          setBusyProgress(p * 0.96)
        },
      })
      repaintFromData(out)
      const sec = ((performance.now() - t0) / 1000).toFixed(1)
      setInfoText(`${s.w}×${s.h} · 已消除 ${rectsCopy.length} 处 · ${sec}s`)
      setRects([])
      setSelRect(-1)
      scheduleSave(stickers, tool)
    } catch (err: unknown) {
      alert(`消除失败：${err instanceof Error ? err.message : String(err)}`)
    } finally {
      setBusyText(null)
      setBusyProgress(0)
    }
  }

  const renderCompositeBlob = (): Promise<Blob> => {
    const s = stateRef.current
    const c = document.createElement('canvas')
    c.width = s.w
    c.height = s.h
    const g = c.getContext('2d')
    if (!g || !s.data) return Promise.reject(new Error('画布未就绪'))
    g.putImageData(new ImageData(new Uint8ClampedArray(s.data), s.w, s.h), 0, 0)
    for (const stk of stickers.slice().sort((a, b) => a.z - b.z)) {
      const loaded = s.assets.get(stk.assetId)
      if (loaded?.img.complete) {
        g.save()
        g.translate(stk.x, stk.y)
        g.rotate(stk.rot)
        g.globalAlpha = stk.opacity ?? 1
        g.drawImage(loaded.img, -stk.w / 2, -stk.h / 2, stk.w, stk.h)
        g.restore()
      }
    }
    return new Promise((resolve, reject) =>
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('导出 PNG 失败'))), 'image/png'),
    )
  }

  const exportPng = async () => {
    if (!stateRef.current.w) return
    const blob = await renderCompositeBlob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${stateRef.current.name}-clean.png`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 4000)
  }

  const handoffResult = async (target: 'collage' | 'photo') => {
    if (!stateRef.current.w) return
    const blob = await renderCompositeBlob()
    const file = new File([blob], `${stateRef.current.name}-clean.png`, { type: 'image/png' })
    if (target === 'collage') {
      sendToCollage(file)
      navigate('/collage')
    } else {
      sendToPhoto(file)
      navigate('/')
    }
  }

  const importAssetFiles = async (files: FileList | File[]) => {
    const imgs = Array.from(files).filter(
      (f) => /^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name),
    )
    if (imgs.length === 0) return
    setBusyText(`导入素材 0/${imgs.length}`)
    setBusyProgress(0)
    let count = 0
    for (const f of imgs) {
      try {
        await createSharedAssetFromFile(f, f.name, 'upload')
      } catch {
        /* 跳过异常图片 */
      }
      count += 1
      setBusyText(`导入素材 ${count}/${imgs.length}`)
      setBusyProgress(count / imgs.length)
    }
    setBusyText(null)
    await reloadAssets()
  }

  const handlePickDir = async () => {
    const picker = (window as unknown as { showDirectoryPicker?: (opts: { mode: string }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker
    if (!picker) {
      assetDirRef.current?.click()
      return
    }
    try {
      const dir = await picker({ mode: 'read' })
      const files: File[] = []
      const entries = (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()
      for await (const [, handle] of entries) {
        if (handle.kind !== 'file') continue
        const f = await (handle as FileSystemFileHandle).getFile()
        if (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(f.name)) files.push(f)
      }
      if (files.length === 0) {
        alert('该文件夹内没有可用图片')
        return
      }
      await importAssetFiles(files)
    } catch {
      /* 用户取消 */
    }
  }

  const addSticker = (asset: AssetItem) => {
    const s = stateRef.current
    if (!s.w) {
      alert('请先打开一张底图，再添加贴纸')
      return
    }
    const maxSide = Math.min(s.w, s.h) * 0.35
    const k = Math.min(1, maxSide / Math.max(asset.width || 1, asset.height || 1))
    const nextStk: EraserSticker = {
      id: newUid(),
      assetId: asset.id,
      x: s.w / 2,
      y: s.h / 2,
      w: Math.max(16, (asset.width || 100) * k),
      h: Math.max(16, (asset.height || 100) * k),
      rot: 0,
      opacity: 1,
      z: stickers.length ? Math.max(...stickers.map((t) => t.z)) + 1 : 1,
    }
    const nextList = [...stickers, nextStk]
    setStickers(nextList)
    setSelSticker(nextList.length - 1)
    setTool('sticker')
    scheduleSave(nextList, 'sticker')
  }

  // 键盘快捷键与粘贴导入
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const it of items) {
        if (it.type.startsWith('image/')) {
          const f = it.getAsFile()
          if (f) void loadFile(f)
          break
        }
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName.toLowerCase() ?? ''
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return
      if (e.key === ' ' && stateRef.current.w) {
        stateRef.current.spaceDown = true
        e.preventDefault()
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (tool === 'box' && selRect >= 0 && !busyText) {
          e.preventDefault()
          setRects((prev) => prev.filter((_, i) => i !== selRect))
          setSelRect(-1)
        } else if (tool === 'sticker' && selSticker >= 0) {
          e.preventDefault()
          const next = stickers.filter((_, i) => i !== selSticker)
          setStickers(next)
          setSelSticker(-1)
          scheduleSave(next, tool)
        }
      } else if (e.key === ']' && tool === 'sticker' && selSticker >= 0 && stickers.length > 0) {
        const nextZ = Math.max(...stickers.map((t) => t.z)) + 1
        const next = stickers.map((stk, i) => (i === selSticker ? { ...stk, z: nextZ } : stk))
        setStickers(next)
        scheduleSave(next, tool)
      } else if (e.key === '[' && tool === 'sticker' && selSticker >= 0 && stickers.length > 0) {
        const nextZ = Math.min(...stickers.map((t) => t.z)) - 1
        const next = stickers.map((stk, i) => (i === selSticker ? { ...stk, z: nextZ } : stk))
        setStickers(next)
        scheduleSave(next, tool)
      }
    }
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === ' ') stateRef.current.spaceDown = false
    }
    window.addEventListener('paste', onPaste)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('paste', onPaste)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [loadFile, undo, redo, tool, selRect, selSticker, stickers, busyText, scheduleSave])

  const toImg = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current
    if (!canvas) return { x: 0, y: 0 }
    const r = canvas.getBoundingClientRect()
    const s = stateRef.current
    return { x: (clientX - r.left - s.ox) / s.scale, y: (clientY - r.top - s.oy) / s.scale }
  }

  const stickerLocal = (stk: EraserSticker, px: number, py: number) => {
    const dx = px - stk.x
    const dy = py - stk.y
    const c = Math.cos(-stk.rot)
    const sn = Math.sin(-stk.rot)
    return { x: dx * c - dy * sn, y: dx * sn + dy * c }
  }

  const hitSticker = (px: number, py: number): number => {
    const sorted = stickers.map((stk, i) => ({ stk, i })).sort((a, b) => b.stk.z - a.stk.z)
    for (const { stk, i } of sorted) {
      const l = stickerLocal(stk, px, py)
      if (Math.abs(l.x) <= stk.w / 2 && Math.abs(l.y) <= stk.h / 2) return i
    }
    return -1
  }

  const hitStickerHandle = (stk: EraserSticker, px: number, py: number) => {
    const s = stateRef.current
    const l = stickerLocal(stk, px, py)
    const tol = 9 / s.scale
    const hw = stk.w / 2
    const hh = stk.h / 2
    const ry = -hh - 26 / s.scale
    if (Math.hypot(l.x, l.y - ry) <= tol + 2 / s.scale) return 'rotate' as const
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      if (Math.hypot(l.x - sx * hw, l.y - sy * hh) <= tol) return 'scale' as const
    }
    return null
  }

  const onWheel = (e: ReactWheelEvent<HTMLCanvasElement>) => {
    const s = stateRef.current
    if (!s.w) return
    e.preventDefault()
    const p = toImg(e.clientX, e.clientY)
    const ns = clamp(s.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.02, 32)
    s.ox -= p.x * (ns - s.scale)
    s.oy -= p.y * (ns - s.scale)
    s.scale = ns
    syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current
    if (!s.w || busyText) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p = toImg(e.clientX, e.clientY)

    if (e.button === 1 || e.button === 2 || s.spaceDown) {
      s.drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, ox: s.ox, oy: s.oy }
      setCursorStyle('grabbing')
      return
    }
    if (e.button !== 0) return

    if (tool === 'sticker') {
      const cur = stickers[selSticker]
      if (cur) {
        const h = hitStickerHandle(cur, p.x, p.y)
        if (h === 'rotate') {
          s.drag = {
            mode: 'rotate',
            idx: selSticker,
            a0: Math.atan2(p.y - cur.y, p.x - cur.x),
            rot0: cur.rot,
          }
          return
        }
        if (h === 'scale') {
          s.drag = {
            mode: 'scale',
            idx: selSticker,
            d0: Math.hypot(p.x - cur.x, p.y - cur.y) || 1,
            w0: cur.w,
            h0: cur.h,
          }
          return
        }
      }
      const hit = hitSticker(p.x, p.y)
      if (hit >= 0) {
        const stk = stickers[hit]
        const nextZ = Math.max(...stickers.map((t) => t.z)) + 1
        setStickers((prev) => prev.map((item, i) => (i === hit ? { ...item, z: nextZ } : item)))
        setSelSticker(hit)
        s.drag = { mode: 'smove', idx: hit, dx: p.x - stk.x, dy: p.y - stk.y }
        return
      }
      setSelSticker(-1)
      return
    }

    const hitIdx = rects.findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
    if (hitIdx >= 0) {
      const r = rects[hitIdx]
      setSelRect(hitIdx)
      s.drag = { mode: 'rmove', idx: hitIdx, dx: p.x - r.x, dy: p.y - r.y }
      return
    }
    setSelRect(-1)
    const x0 = clamp(p.x, 0, s.w)
    const y0 = clamp(p.y, 0, s.h)
    s.drag = { mode: 'new', x0, y0, x1: x0, y1: y0 }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current
    if (!s.w) return
    const p = toImg(e.clientX, e.clientY)
    const d = s.drag

    if (!d) {
      if (tool === 'sticker') {
        const cur = stickers[selSticker]
        const h = cur ? hitStickerHandle(cur, p.x, p.y) : null
        setCursorStyle(h === 'rotate' ? 'grab' : h === 'scale' ? 'nwse-resize' : hitSticker(p.x, p.y) >= 0 ? 'move' : 'default')
      } else {
        const over = rects.some((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h)
        setCursorStyle(over ? 'move' : 'crosshair')
      }
      return
    }

    if (d.mode === 'pan') {
      s.ox = d.ox + (e.clientX - d.sx)
      s.oy = d.oy + (e.clientY - d.sy)
      syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
    } else if (d.mode === 'new') {
      d.x1 = clamp(p.x, 0, s.w)
      d.y1 = clamp(p.y, 0, s.h)
      s.previewRect = {
        x: Math.min(d.x0, d.x1),
        y: Math.min(d.y0, d.y1),
        w: Math.abs(d.x1 - d.x0),
        h: Math.abs(d.y1 - d.y0),
      }
      syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
    } else if (d.mode === 'rmove') {
      setRects((prev) =>
        prev.map((r, i) =>
          i === d.idx
            ? { ...r, x: clamp(p.x - d.dx, 0, s.w - r.w), y: clamp(p.y - d.dy, 0, s.h - r.h) }
            : r,
        ),
      )
    } else if (d.mode === 'smove') {
      setStickers((prev) =>
        prev.map((stk, i) =>
          i === d.idx
            ? { ...stk, x: clamp(p.x - d.dx, 0, s.w), y: clamp(p.y - d.dy, 0, s.h) }
            : stk,
        ),
      )
    } else if (d.mode === 'scale') {
      const stk = stickers[d.idx]
      if (!stk) return
      const dist = Math.hypot(p.x - stk.x, p.y - stk.y)
      const k = clamp(dist / d.d0, 0.02, 40)
      setStickers((prev) =>
        prev.map((item, i) =>
          i === d.idx
            ? { ...item, w: clamp(d.w0 * k, 4, s.w * 4), h: clamp(d.h0 * k, 4, s.h * 4) }
            : item,
        ),
      )
    } else if (d.mode === 'rotate') {
      const stk = stickers[d.idx]
      if (!stk) return
      let a = Math.atan2(p.y - stk.y, p.x - stk.x) - d.a0 + d.rot0
      if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12)
      setStickers((prev) => prev.map((item, i) => (i === d.idx ? { ...item, rot: a } : item)))
    }
  }

  const onPointerUp = () => {
    const s = stateRef.current
    const d = s.drag
    s.drag = null
    s.previewRect = null
    if (!d) return
    if (d.mode === 'new') {
      const r: EraserRect = {
        x: Math.round(Math.min(d.x0, d.x1)),
        y: Math.round(Math.min(d.y0, d.y1)),
        w: Math.round(Math.abs(d.x1 - d.x0)),
        h: Math.round(Math.abs(d.y1 - d.y0)),
      }
      if (r.w >= 4 && r.h >= 4) {
        const next = [...rects, r]
        setRects(next)
        setSelRect(next.length - 1)
      } else {
        syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
      }
    } else if (d.mode === 'rmove') {
      setRects((prev) =>
        prev.map((r, i) => (i === d.idx ? { ...r, x: Math.round(r.x), y: Math.round(r.y) } : r)),
      )
    } else if (d.mode === 'smove' || d.mode === 'scale' || d.mode === 'rotate') {
      scheduleSave(stickers, tool)
    }
  }

  const handleDropFiles = useCallback(
    (files: FileList) => {
      const f = files[0]
      if (f) void loadFile(f)
    },
    [loadFile],
  )

  const { dragging: isDropping, dismiss: dismissDrop } = useGlobalFileDrop({
    enabled: !modelOpen,
    onDropFiles: handleDropFiles,
  })

  const totalArea = rects.reduce((acc, r) => acc + r.w * r.h, 0)
  const estSec =
    engine === 'ai' ? Math.max(15, totalArea / 20000) : Math.max(0.2, (totalArea / 100000) * 1.7)

  return (
    <div className="eraser-scope animate-fade-in">
      <div className="eraser-toolbar">
        <div className="eraser-toolbar-group">
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> {docDims ? '更换图片' : '打开图片'}
          </button>
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            disabled={history.length === 0 || Boolean(busyText)}
            onClick={undo}
            title="Ctrl+Z"
          >
            <Undo2 size={14} /> 撤销
          </button>
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            disabled={future.length === 0 || Boolean(busyText)}
            onClick={redo}
            title="Ctrl+Y"
          >
            <Redo2 size={14} /> 重做
          </button>
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            disabled={!docDims}
            onPointerDown={() => {
              stateRef.current.showOrig = true
              syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
            }}
            onPointerUp={() => {
              stateRef.current.showOrig = false
              syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
            }}
            onPointerLeave={() => {
              stateRef.current.showOrig = false
              syncRefsAndRedraw(rects, selRect, stickers, selSticker, tool)
            }}
          >
            <Eye size={14} /> 按住对比原图
          </button>
          {docDims && (
            <button
              type="button"
              className="apple-btn apple-btn-ghost apple-btn-sm"
              onClick={fitView}
              title="居中适应画布"
            >
              <Maximize2 size={13} /> 适应画布
            </button>
          )}
        </div>

        <span className="eraser-spacer" />

        <div className="eraser-toolbar-group">
          <span className="eraser-meta-pill">{infoText}</span>
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            onClick={() => setModelOpen(true)}
          >
            <Cpu size={14} /> AI 模型{modelCached ? '（已缓存）' : ''}
          </button>
        </div>
      </div>

      <div className="eraser-workspace">
        <div ref={stageRef} className="eraser-stage">
          <canvas
            ref={canvasRef}
            className="eraser-canvas"
            style={{ cursor: cursorStyle }}
            onWheel={onWheel}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onContextMenu={(e) => e.preventDefault()}
          />

          {!docDims && (
            <div className="eraser-empty">
              <div
                className="eraser-empty-card"
                role="button"
                tabIndex={0}
                onClick={() => fileInputRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    fileInputRef.current?.click()
                  }
                }}
              >
                <div className="eraser-empty-icon">
                  <UploadCloud size={28} />
                </div>
                <h2 className="eraser-empty-title">框选消除与浮动贴纸</h2>
                <p className="eraser-empty-hint">
                  框选艺术字、水印或杂物后一键消除，框外像素逐字节无损保留
                </p>
                <div className="eraser-empty-formats">
                  <span>PNG</span>
                  <span>JPG</span>
                  <span>WebP</span>
                  <span>无损导出</span>
                </div>
                <div className="eraser-empty-shortcuts">
                  <span>
                    <kbd className="eraser-kbd">Ctrl+V</kbd> 粘贴
                  </span>
                  <span>
                    <kbd className="eraser-kbd">滚轮</kbd> 缩放
                  </span>
                  <span>
                    <kbd className="eraser-kbd">空格+拖动</kbd> 平移
                  </span>
                  <span>
                    <kbd className="eraser-kbd">Delete</kbd> 删除
                  </span>
                  <span>
                    <kbd className="eraser-kbd">Ctrl+Z</kbd> 撤销
                  </span>
                </div>
                <button
                  type="button"
                  className="apple-btn apple-btn-primary"
                  onClick={(e) => {
                    e.stopPropagation()
                    fileInputRef.current?.click()
                  }}
                >
                  <Upload size={15} /> 选择图片或拖拽至此处
                </button>
              </div>
            </div>
          )}

          {busyText && (
            <div className="eraser-busy-overlay">
              <div className="eraser-busy-card">
                <div className="eraser-busy-title">处理中…</div>
                <div className="eraser-busy-sub">{busyText}</div>
                <div className="eraser-busy-bar">
                  <div
                    className="eraser-busy-bar-fill"
                    style={{ width: `${Math.round(busyProgress * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <aside className="eraser-sidebar">
          <div className="eraser-sidebar-scroll">
            <div className="eraser-sec">
              <h3 className="eraser-sec-title">操作模式</h3>
              <div className="eraser-seg">
                <button
                  type="button"
                  className={`eraser-seg-btn${tool === 'box' ? ' is-active' : ''}`}
                  onClick={() => setTool('box')}
                >
                  <Eraser size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: -2 }} />
                  框选消除
                </button>
                <button
                  type="button"
                  className={`eraser-seg-btn${tool === 'sticker' ? ' is-active' : ''}`}
                  onClick={() => setTool('sticker')}
                >
                  <Sparkles size={13} style={{ display: 'inline', marginRight: 4, verticalAlign: -2 }} />
                  素材贴纸
                </button>
              </div>
            </div>

            {tool === 'box' ? (
              <div className="eraser-sec">
                <h3 className="eraser-sec-title">
                  <span>消除选框</span>
                  <span>{rects.length > 0 ? `${rects.length} 处` : ''}</span>
                </h3>
                <div className="eraser-list">
                  {rects.length === 0 ? (
                    <p className="eraser-meta">在左侧图片上拖出矩形框即可开始</p>
                  ) : (
                    rects.map((r, i) => (
                      <div
                        key={`${i}_${r.x}_${r.y}`}
                        className={`eraser-row${i === selRect ? ' is-active' : ''}`}
                        onClick={() => setSelRect(i)}
                      >
                        <span className="eraser-row-idx">{i + 1}</span>
                        <span className="eraser-row-name">
                          {r.w}×{r.h}
                        </span>
                        <button
                          type="button"
                          className="eraser-row-del"
                          onClick={(ev) => {
                            ev.stopPropagation()
                            setRects((prev) => prev.filter((_, idx) => idx !== i))
                            setSelRect(-1)
                          }}
                        >
                          删除
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <div className="eraser-field">
                  <span>边缘外扩</span>
                  <input
                    type="range"
                    min={0}
                    max={24}
                    step={1}
                    value={grow}
                    onChange={(e) => setGrow(Number(e.target.value))}
                  />
                  <span className="eraser-field-val">{grow}px</span>
                </div>

                <div className="eraser-field">
                  <span>消除引擎</span>
                  <select
                    className="apple-select"
                    style={{ minWidth: 186, flex: '1 1 180px', height: 32, fontSize: 12.5 }}
                    value={engine}
                    onChange={(e) => setEngine(e.target.value as EraserEngine)}
                  >
                    <option value="ai">AI 精细（LaMa）</option>
                    <option value="js">快速本地（PatchMatch）</option>
                  </select>
                </div>

                {rects.length > 0 && (
                  <p className="eraser-run-hint">
                    选中 {rects.length} 处 · {totalArea.toLocaleString()} 像素 · 预计约{' '}
                    {estSec < 1 ? '<1' : estSec.toFixed(1)} 秒
                    {engine === 'ai' && !modelCached ? '（首次需拉取模型，或先点顶栏「AI 模型」预缓存）' : ''}
                  </p>
                )}
              </div>
            ) : (
              <div className="eraser-sec">
                <h3 className="eraser-sec-title">
                  <span>共享本地素材库</span>
                  <span>{assetList.length > 0 ? `${assetList.length} 个` : ''}</span>
                </h3>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="apple-btn apple-btn-secondary apple-btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => void handlePickDir()}
                  >
                    <FolderOpen size={13} /> 扫描文件夹
                  </button>
                  <button
                    type="button"
                    className="apple-btn apple-btn-secondary apple-btn-sm"
                    style={{ flex: 1 }}
                    onClick={() => assetFilesRef.current?.click()}
                  >
                    <ImagePlus size={13} /> 添加图片
                  </button>
                </div>

                <div className="eraser-asset-grid">
                  {assetList.map((a) => (
                    <div
                      key={a.id}
                      className="eraser-thumb"
                      title={`${a.name}（${a.width}×${a.height}）点击叠加为贴纸`}
                      onClick={() => addSticker(a)}
                    >
                      <img src={a.thumb} alt={a.name} />
                      <button
                        type="button"
                        className="eraser-thumb-del"
                        title="删除素材"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          void removeSharedAsset(a.id).then(() => {
                            setStickers((prev) => prev.filter((s) => s.assetId !== a.id))
                            return reloadAssets()
                          })
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
                {assetList.length === 0 && (
                  <p className="eraser-meta" style={{ marginTop: 8 }}>
                    与拼图工坊共用本地素材库，透明 PNG 贴纸点击即可叠加。
                  </p>
                )}

                <h3 className="eraser-sec-title" style={{ marginTop: 14 }}>
                  <span>贴纸图层</span>
                  <span>{stickers.length > 0 ? `${stickers.length} 层` : ''}</span>
                </h3>
                <div className="eraser-list">
                  {stickers.length === 0 ? (
                    <p className="eraser-meta">暂未添加贴纸，点击上方缩略图叠加</p>
                  ) : (
                    stickers
                      .slice()
                      .sort((a, b) => b.z - a.z)
                      .map((stk) => {
                        const idx = stickers.findIndex((x) => x.id === stk.id)
                        const a = assetList.find((x) => x.id === stk.assetId)
                        return (
                          <div
                            key={stk.id}
                            className={`eraser-row${idx === selSticker ? ' is-active' : ''}`}
                            onClick={() => setSelSticker(idx)}
                          >
                            <span className="eraser-row-idx">{stk.z}</span>
                            <span className="eraser-row-name">{a?.name ?? '贴纸'}</span>
                            <button
                              type="button"
                              className="eraser-row-del"
                              onClick={(ev) => {
                                ev.stopPropagation()
                                const next = stickers.filter((x) => x.id !== stk.id)
                                setStickers(next)
                                setSelSticker(-1)
                                scheduleSave(next, tool)
                              }}
                            >
                              删除
                            </button>
                          </div>
                        )
                      })
                  )}
                </div>
              </div>
            )}

            <div className="eraser-sec eraser-sec-tips">
              <h3 className="eraser-sec-title">说明与隐私</h3>
              <div className="eraser-tips">
                仅修改<strong>框内像素</strong>，框外逐字节原样保留，固定输出无损 PNG；贴纸位于独立图层，导出或流转时合成。
              </div>
            </div>
          </div>

          <div className="eraser-sidebar-footer">
            {tool === 'box' && (
              <button
                type="button"
                className="apple-btn apple-btn-primary eraser-cta-btn"
                disabled={rects.length === 0 || Boolean(busyText)}
                onClick={() => void runErase()}
              >
                <Eraser size={15} />
                {rects.length > 0 ? `开始消除（${rects.length} 处）` : '请先在画布框选区域'}
              </button>
            )}
            <button
              type="button"
              className={`apple-btn ${tool === 'sticker' ? 'apple-btn-primary' : 'apple-btn-secondary'} eraser-cta-btn`}
              disabled={!docDims}
              onClick={() => void exportPng()}
            >
              <Download size={15} /> 导出无损 PNG
            </button>
            {docDims && (
              <div className="eraser-handoff-row">
                <button
                  type="button"
                  className="apple-btn apple-btn-ghost apple-btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => void handoffResult('photo')}
                  title="将当前图像直接送到图片工坊继续处理"
                >
                  <Send size={13} /> 发图片工坊
                </button>
                <button
                  type="button"
                  className="apple-btn apple-btn-ghost apple-btn-sm"
                  style={{ flex: 1 }}
                  onClick={() => void handoffResult('collage')}
                  title="将当前图像直接送到拼图工坊"
                >
                  <LayoutGrid size={13} /> 发拼图工坊
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>

      {isDropping && (
        <div className="eraser-global-drop" onClick={dismissDrop} aria-hidden="true">
          <div className="eraser-global-drop-card">
            <UploadCloud size={32} />
            <strong>松手即可载入图片到框选消除</strong>
            <span>纯本地处理 · 框外像素逐字节无损保留</span>
          </div>
        </div>
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void loadFile(f)
        }}
      />
      <input
        ref={assetFilesRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void importAssetFiles(e.target.files)
          e.target.value = ''
        }}
      />
      <input
        ref={assetDirRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        onChange={(e) => {
          if (e.target.files) void importAssetFiles(e.target.files)
          e.target.value = ''
        }}
      />

      <ModelModal
        open={modelOpen}
        onClose={() => setModelOpen(false)}
        onModelReady={() => void hasCachedModel().then(setModelCached)}
      />
    </div>
  )
}
