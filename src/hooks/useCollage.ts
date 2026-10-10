import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AssetOverlay, CanvasStyle, CellBorder, CellSizeScale, ExportOptions, GridLayout, OriginalGridConfig, PhotoItem, PhotoTransform, TextItem, WatermarkConfig } from '../types'
import { getLayoutsForCount, MAX_COUNT, MIN_COUNT } from '../lib/layouts'
import { applyTrackScale, fitOriginalGrid, parseRatio, solveOriginalGrid } from '../lib/geometry'
import { BASE_WIDTH, DEFAULT_TRANSFORM, effectiveStyle, type CollageScene } from '../lib/render'
import { DEFAULT_WATERMARK } from '../lib/watermark'
import { loadImageFiles, disposePhoto } from '../lib/image'

/**
 * 编辑器状态管理
 * ------------------------------------------------------------------
 * 核心约定：**图片数组的顺序就是画面的排布顺序**。
 *   格子[i] 显示的永远是 photos[i]，没有第二份「谁在哪个格子」的映射表。
 *
 * 这样换来三点好处：
 *   1. 切换布局 / 改变图片数量时无需重新映射，自动保持一致
 *   2. 交换、排序、删除都退化成数组操作，不会出现状态不同步
 *   3. 超出格子数的图片自然成为「未使用」，逻辑自洽
 */

export const DEFAULT_STYLE: CanvasStyle = {
  ratio: 'auto',
  customWidth: 1600,
  customHeight: 900,
  margin: 0,
  gap: 12,
  radius: 0,
  background: '#ffffff',
  transparent: false,
  seamless: false,
}

export const DEFAULT_EXPORT: ExportOptions = {
  format: 'png',
  quality: 0.92,
  width: 2048,
}

/** 文字图层的默认参数 */
export const DEFAULT_TEXT = {
  fontFamily: 'sans-serif',
  fontSize: 48,
  color: '#111827',
  lineHeight: 1.25,
  letterSpacing: 0,
  align: 'center' as const,
  underline: false,
  strokeColor: '#111827',
  strokeWidth: 0,
  shadowColor: '#000000',
  shadowBlur: 0,
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  opacity: 1,
}

const SETTINGS_KEY = 'merge-image:settings'

/** 原图比例拼图默认配置（关闭；2 行 × 2 列，启用时会按图片数自动补足容量） */
export const DEFAULT_ORIG_GRID: OriginalGridConfig = { enabled: false, rows: 2, cols: 2 }

interface PersistedSettings {
  style: CanvasStyle
  exportOptions: ExportOptions
  origGrid: OriginalGridConfig
}

function readParams(): { count: number; layoutIndex: number; origGrid?: Partial<OriginalGridConfig> } {
  if (typeof window === 'undefined') return { count: 2, layoutIndex: 0, origGrid: undefined }
  const params = new URLSearchParams(window.location.search)
  const count = Number(params.get('count'))
  const layout = Number(params.get('layout'))
  // 原图比例拼图：og=1/0 强制开关；orr/orc 行列数（1~16）
  const og = params.get('og')
  const orr = Number(params.get('orr'))
  const orc = Number(params.get('orc'))
  const hasOrigGrid = og === '1' || og === '0' || (Number.isFinite(orr) && orr >= 1 && orr <= 16) || (Number.isFinite(orc) && orc >= 1 && orc <= 16)
  return {
    count: Number.isFinite(count) && count >= MIN_COUNT && count <= MAX_COUNT ? Math.round(count) : 2,
    layoutIndex: Number.isFinite(layout) && layout >= 0 ? Math.round(layout) : 0,
    origGrid: hasOrigGrid
      ? {
          ...(og === '1' ? { enabled: true } : og === '0' ? { enabled: false } : null),
          ...(Number.isFinite(orr) && orr >= 1 ? { rows: Math.min(16, Math.round(orr)) } : null),
          ...(Number.isFinite(orc) && orc >= 1 ? { cols: Math.min(16, Math.round(orc)) } : null),
        }
      : undefined,
  }
}

function loadSettings(): PersistedSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { style: DEFAULT_STYLE, exportOptions: DEFAULT_EXPORT, origGrid: DEFAULT_ORIG_GRID }
    const parsed = JSON.parse(raw) as Partial<PersistedSettings>
    return {
      style: { ...DEFAULT_STYLE, ...(parsed.style ?? {}) },
      exportOptions: { ...DEFAULT_EXPORT, ...(parsed.exportOptions ?? {}) },
      origGrid: { ...DEFAULT_ORIG_GRID, ...(parsed.origGrid ?? {}) },
    }
  } catch {
    return { style: DEFAULT_STYLE, exportOptions: DEFAULT_EXPORT, origGrid: DEFAULT_ORIG_GRID }
  }
}

export function useCollage() {
  const initial = useRef(readParams()).current
  const persisted = useRef(loadSettings()).current

  const [count, setCountRaw] = useState(initial.count)
  const [layoutIndex, setLayoutIndexRaw] = useState(initial.layoutIndex)
  const [origGrid, setOrigGridRaw] = useState<OriginalGridConfig>(() => ({
    ...persisted.origGrid,
    ...(initial.origGrid ?? {}),
  }))
  const [photos, setPhotos] = useState<PhotoItem[]>([])
  const [transforms, setTransforms] = useState<Record<string, PhotoTransform>>({})
  const [texts, setTexts] = useState<TextItem[]>([])
  const [cellBorders, setCellBorders] = useState<Record<string, CellBorder>>({})
  const [cellSizes, setCellSizes] = useState<Record<string, CellSizeScale>>({})
  // 自适应框体调整：单格所占行列的 fr 权重乘子（烘焙进 scene.layout 的轨道）
  const [cellTrack, setCellTrack] = useState<Record<string, CellSizeScale>>({})
  const [overlays, setOverlays] = useState<AssetOverlay[]>([])
  const [watermark, setWatermarkRaw] = useState<WatermarkConfig>(DEFAULT_WATERMARK)
  const [watermarkImage, setWatermarkImage] = useState<HTMLImageElement | null>(null)
  const [style, setStyleRaw] = useState<CanvasStyle>(persisted.style)
  const [exportOptions, setExportOptionsRaw] = useState<ExportOptions>(persisted.exportOptions)
  const [notice, setNotice] = useState<string | null>(null)

  const layouts = useMemo(() => getLayoutsForCount(count), [count])
  const layout: GridLayout = layouts[Math.min(layoutIndex, layouts.length - 1)] ?? layouts[0]

  // —— URL 同步：与 /editor?count=2&layout=0 的地址格式保持一致 ——
  // 原图比例拼图追加 og（开关）/ orr（行）/ orc（列）参数
  useEffect(() => {
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    params.set('count', String(count))
    params.set('layout', String(layouts.indexOf(layout)))
    params.set('og', origGrid.enabled ? '1' : '0')
    if (origGrid.enabled) {
      params.set('orr', String(origGrid.rows))
      params.set('orc', String(origGrid.cols))
    } else {
      params.delete('orr')
      params.delete('orc')
    }
    const next = `${window.location.pathname}?${params.toString()}`
    window.history.replaceState(null, '', next)
  }, [count, layoutIndex, layouts, layout, origGrid.enabled, origGrid.rows, origGrid.cols])

  // —— 设置持久化 ——
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ style, exportOptions, origGrid }))
    } catch {
      /* 隐私模式下 localStorage 可能不可写，忽略即可 */
    }
  }, [style, exportOptions, origGrid])

  // —— 切换布局模板时复位「单框调整」——
  // 框体权重是叠加在「旧模板的行列」上的，直接套到新模板会按错误的行列分配、看起来像错位；
  // 因此换模板（或换图片数量）时一律清空，保证「模板调换」后是干净的初始构图。
  const layoutId = layout.id
  useEffect(() => {
    setCellTrack({})
  }, [layoutId])

  // —— 切换「原图比例拼图」模式时同样复位单框调整（该模式下无网格轨道概念）——
  const origEnabled = origGrid.enabled
  useEffect(() => {
    setCellTrack({})
  }, [origEnabled])

  const setCount = useCallback((next: number) => {
    setCountRaw((prev) => {
      const clamped = Math.min(MAX_COUNT, Math.max(MIN_COUNT, Math.round(next)))
      if (clamped === prev) return prev
      // 保持当前布局的序号，超出新布局数量时退回第一个
      setLayoutIndexRaw((i) => (i < getLayoutsForCount(clamped).length ? i : 0))
      return clamped
    })
  }, [])

  const setLayoutIndex = useCallback((index: number) => {
    setLayoutIndexRaw(Math.max(0, index))
  }, [])

  /**
   * 更新「原图比例拼图」配置。
   * 原图模式以导入图片数为准（与画布解算一致），而非「图片数量」选择器。
   * 显式改行数 → 列数自动补足（行 × 列 ≥ 图片数）；显式改列数 → 行数自动补足；
   * 仅开启（不给行列）→ 按图片数取接近方形的默认排布。
   */
  const setOrigGrid = useCallback((patch: Partial<OriginalGridConfig>) => {
    setOrigGridRaw((prev) => {
      const photoCount = photos.length
      const clamp = (v: number) => Math.min(16, Math.max(1, Math.round(v) || 1))
      const next = { ...prev, ...patch }
      next.rows = clamp(next.rows)
      next.cols = clamp(next.cols)
      if (patch.enabled && patch.rows == null && patch.cols == null) {
        next.cols = clamp(Math.ceil(Math.sqrt(photoCount)))
        next.rows = clamp(Math.ceil(photoCount / next.cols))
        return next
      }
      if (patch.rows != null) next.cols = clamp(Math.ceil(photoCount / next.rows))
      if (patch.cols != null) next.rows = clamp(Math.ceil(photoCount / next.cols))
      return next
    })
  }, [photos.length])

  // 原图比例拼图启用时，导入图片数变化后自动补足容量（保列补行，不足再补列）
  useEffect(() => {
    if (!origGrid.enabled) return
    const photoCount = photos.length
    if (origGrid.rows * origGrid.cols >= photoCount) return
    setOrigGridRaw((prev) => {
      let rows = Math.min(16, Math.max(1, Math.ceil(photoCount / Math.max(1, prev.cols))))
      let cols = prev.cols
      if (rows * cols < photoCount) cols = Math.min(16, Math.max(1, Math.ceil(photoCount / Math.max(1, rows))))
      if (rows * cols < photoCount) rows = Math.min(16, Math.max(1, Math.ceil(photoCount / Math.max(1, cols))))
      return { ...prev, rows, cols }
    })
  }, [photos.length, origGrid.enabled, origGrid.rows, origGrid.cols])

  const setStyle = useCallback((patch: Partial<CanvasStyle>) => {
    setStyleRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  const setExportOptions = useCallback((patch: Partial<ExportOptions>) => {
    setExportOptionsRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  const setWatermark = useCallback((patch: Partial<WatermarkConfig>) => {
    setWatermarkRaw((prev) => ({ ...prev, ...patch }))
  }, [])

  /** 追加图片；返回真正新增的数量 */
  const addFiles = useCallback(async (files: File[] | FileList) => {
    const { photos: loaded, errors } = await loadImageFiles(files)
    if (loaded.length > 0) {
      setPhotos((prev) => [...prev, ...loaded])
    }
    if (errors.length > 0) setNotice(errors[0])
    return loaded.length
  }, [])

  const removePhoto = useCallback((id: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id)
      if (target) disposePhoto(target)
      return prev.filter((p) => p.id !== id)
    })
    setTransforms((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  /** 替换指定位置的图片（位置为空时相当于在该处插入） */
  const replacePhotoAt = useCallback(async (index: number, file: File) => {
    const { photos: loaded, errors } = await loadImageFiles([file])
    if (loaded.length === 0) {
      if (errors.length > 0) setNotice(errors[0])
      return
    }
    setPhotos((prev) => {
      if (index < 0 || index > prev.length) return prev
      const next = prev.slice()
      const old = next[index]
      next[index] = loaded[0]
      if (old) disposePhoto(old)
      return next
    })
  }, [])

  /** 交换两个格子里的图片（索引越界时自动忽略） */
  const swapSlots = useCallback((a: number, b: number) => {
    setPhotos((prev) => {
      if (a === b || a < 0 || b < 0 || a >= prev.length || b >= prev.length) return prev
      const next = prev.slice()
      const tmp = next[a]
      next[a] = next[b]
      next[b] = tmp
      return next
    })
  }, [])

  const updateTransform = useCallback((id: string, patch: Partial<PhotoTransform>) => {
    setTransforms((prev) => ({
      ...prev,
      [id]: { ...(prev[id] ?? DEFAULT_TRANSFORM), ...patch },
    }))
  }, [])

  const resetTransform = useCallback((id: string) => {
    setTransforms((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  const clearAll = useCallback(() => {
    setPhotos((prev) => {
      prev.forEach(disposePhoto)
      return []
    })
    setTransforms({})
    setTexts([])
    setCellBorders({})
    setCellSizes({})
    setCellTrack({})
    setOverlays([])
    setWatermarkRaw(DEFAULT_WATERMARK)
    setWatermarkImage(null)
  }, [])

  // —— 文字图层 ——
  const textSeedRef = useRef(0)
  const addText = useCallback((partial?: Partial<TextItem>): TextItem => {
    textSeedRef.current += 1
    const id = `t${Date.now().toString(36)}${textSeedRef.current.toString(36)}`
    const item: TextItem = {
      id,
      content: partial?.content ?? '',
      fontFamily: partial?.fontFamily ?? DEFAULT_TEXT.fontFamily,
      fontSize: partial?.fontSize ?? DEFAULT_TEXT.fontSize,
      color: partial?.color ?? DEFAULT_TEXT.color,
      bold: partial?.bold ?? false,
      italic: partial?.italic ?? false,
      rotation: partial?.rotation ?? 0,
      lineHeight: partial?.lineHeight ?? DEFAULT_TEXT.lineHeight,
      letterSpacing: partial?.letterSpacing ?? DEFAULT_TEXT.letterSpacing,
      align: partial?.align ?? DEFAULT_TEXT.align,
      underline: partial?.underline ?? DEFAULT_TEXT.underline,
      strokeColor: partial?.strokeColor ?? DEFAULT_TEXT.strokeColor,
      strokeWidth: partial?.strokeWidth ?? DEFAULT_TEXT.strokeWidth,
      shadowColor: partial?.shadowColor ?? DEFAULT_TEXT.shadowColor,
      shadowBlur: partial?.shadowBlur ?? DEFAULT_TEXT.shadowBlur,
      shadowOffsetX: partial?.shadowOffsetX ?? DEFAULT_TEXT.shadowOffsetX,
      shadowOffsetY: partial?.shadowOffsetY ?? DEFAULT_TEXT.shadowOffsetY,
      opacity: partial?.opacity ?? DEFAULT_TEXT.opacity,
      x: partial?.x ?? 0.5,
      y: partial?.y ?? 0.5,
    }
    setTexts((prev) => [...prev, item])
    return item
  }, [])

  const updateText = useCallback((id: string, patch: Partial<TextItem>) => {
    setTexts((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)))
  }, [])

  const removeText = useCallback((id: string) => {
    setTexts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  // —— 单格边框 ——
  const updateCellBorder = useCallback((cellName: string, patch: Partial<CellBorder>) => {
    setCellBorders((prev) => ({
      ...prev,
      [cellName]: { ...(prev[cellName] ?? { width: 0, color: '#000000', direction: 'center', pattern: 'solid' }), ...patch },
    }))
  }, [])

  // —— 单格大小 ——
  const updateCellSize = useCallback((cellName: string, patch: Partial<CellSizeScale>) => {
    setCellSizes((prev) => ({
      ...prev,
      [cellName]: { ...(prev[cellName] ?? { w: 1, h: 1 }), ...patch },
    }))
  }, [])

  // —— 自适应框体调整 ——
  /** 把指定格子的自适应权重 ×factor（factor>1 放大、<1 缩小）；收敛回 1 时移除记录 */
  const resizeCell = useCallback((cellName: string, factor: number) => {
    setCellTrack((prev) => {
      const cur = prev[cellName] ?? { w: 1, h: 1 }
      const clamp = (v: number) => Math.min(3, Math.max(1 / 3, v))
      const nw = clamp(cur.w * factor)
      const nh = clamp(cur.h * factor)
      const next = { ...prev }
      if (Math.abs(nw - 1) <= 1e-6 && Math.abs(nh - 1) <= 1e-6) delete next[cellName]
      else next[cellName] = { w: nw, h: nh }
      return next
    })
  }, [])

  const resetCellTrack = useCallback((cellName: string) => {
    setCellTrack((prev) => {
      const next = { ...prev }
      delete next[cellName]
      return next
    })
  }, [])

  /** 直接设定某格的框体权重（「单框调整」滑条的绝对取值）；w/h 都回到 1 时移除记录 */
  const setCellTrackScale = useCallback((cellName: string, scale: CellSizeScale) => {
    setCellTrack((prev) => {
      const clampTrack = (v: number) => Math.min(3, Math.max(1 / 3, v))
      const w = clampTrack(scale.w)
      const h = clampTrack(scale.h)
      const next = { ...prev }
      if (Math.abs(w - 1) <= 1e-6 && Math.abs(h - 1) <= 1e-6) delete next[cellName]
      else next[cellName] = { w, h }
      return next
    })
  }, [])

  // —— 浮层素材 ——
  const addOverlay = useCallback((overlay: AssetOverlay) => {
    setOverlays((prev) => [...prev, overlay])
  }, [])

  const updateOverlay = useCallback((id: string, patch: Partial<AssetOverlay>) => {
    setOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)))
  }, [])

  const removeOverlay = useCallback((id: string) => {
    setOverlays((prev) => prev.filter((o) => o.id !== id))
  }, [])

  /**
   * 原图比例拼图解算：开启且有图片时非空。
   * 格子矩形在设计像素下预解算（内容区相对坐标），预览与导出共用同一份结果。
   * 画布比例「自动」时画布随内容；固定 / 自定义比例时网格整体等比缩放居中（不裁切）。
   */
  const origSolution = useMemo(() => {
    if (!origGrid.enabled || photos.length === 0) return null
    const eff = effectiveStyle(style)
    const contentWidth = BASE_WIDTH - eff.margin * 2
    const sol = solveOriginalGrid(
      photos.map((p) => (p.width > 0 && p.height > 0 ? p.width / p.height : 1)),
      origGrid.rows,
      origGrid.cols,
      contentWidth,
      eff.gap,
    )
    // 画布比例用户可自选：非「自动」时求出目标内容区设计高度，网格适配居中
    let targetContentH: number | null = null
    if (style.ratio === 'custom') {
      const w = Math.max(1, style.customWidth || 1600)
      const h = Math.max(1, style.customHeight || 900)
      targetContentH = (BASE_WIDTH * h) / w - eff.margin * 2
    } else if (style.ratio !== 'auto') {
      targetContentH = BASE_WIDTH / parseRatio(style.ratio, 1) - eff.margin * 2
    }
    return fitOriginalGrid(sol, targetContentH)
  }, [origGrid.enabled, origGrid.rows, origGrid.cols, photos, style])

  /** 与格子顺序对齐的槽位（不足为 null） */
  const slots = useMemo<(PhotoItem | null)[]>(() => {
    // 原图比例拼图：格子名 g1..gN 行优先，与 photos 顺序一一对应
    if (origSolution) return origSolution.names.map((_, index) => photos[index] ?? null)
    const names: string[] = []
    for (const row of layout.areas) {
      for (const token of row.trim().split(/\s+/)) {
        if (token && !names.includes(token)) names.push(token)
      }
    }
    return names.map((_, index) => photos[index] ?? null)
  }, [origSolution, layout, photos])

  /** 自适应框体调整后的有效布局：把单格权重烘焙进 gridTemplate 轨道 */
  const effectiveLayout: GridLayout = useMemo(
    () => applyTrackScale(layout, cellTrack),
    [layout, cellTrack],
  )

  const scene: CollageScene = useMemo(
    () => ({ layout: effectiveLayout, slots, transforms, style, originalGrid: origSolution, texts, cellBorders, cellSizes, overlays, watermark, watermarkImage }),
    [effectiveLayout, slots, transforms, style, origSolution, texts, cellBorders, cellSizes, overlays, watermark, watermarkImage],
  )

  const filledCount = slots.filter(Boolean).length
  const emptyCount = slots.length - filledCount
  const unusedCount = Math.max(0, photos.length - slots.length)

  return {
    // 布局
    count,
    layouts,
    layout,
    layoutIndex: layouts.indexOf(layout),
    setCount,
    setLayoutIndex,
    // 原图比例拼图
    origGrid,
    setOrigGrid,
    origSolution,
    // 图片
    photos,
    slots,
    filledCount,
    emptyCount,
    unusedCount,
    addFiles,
    removePhoto,
    replacePhotoAt,
    swapSlots,
    // 变换
    transforms,
    updateTransform,
    resetTransform,
    // 文字图层
    texts,
    addText,
    updateText,
    removeText,
    // 单格边框
    cellBorders,
    updateCellBorder,
    // 单格大小
    cellSizes,
    updateCellSize,
    // 自适应框体调整
    cellTrack,
    resizeCell,
    resetCellTrack,
    setCellTrackScale,
    // 浮层素材
    overlays,
    addOverlay,
    updateOverlay,
    removeOverlay,
    // 水印
    watermark,
    setWatermark,
    watermarkImage,
    setWatermarkImage,
    // 样式与导出
    style,
    setStyle,
    exportOptions,
    setExportOptions,
    scene,
    // 其它
    clearAll,
    notice,
    setNotice,
  }
}

export type CollageStore = ReturnType<typeof useCollage>
