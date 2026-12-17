import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AlertTriangle, Archive, Play, Trash2 } from 'lucide-react'
import { useWorkbenchTransfer } from '../../shared/workbenchTransfer'
import { DropZone } from './components/DropZone'
import { ModeTabs } from './components/ModeTabs'
import { CompressPanel } from './components/panels/CompressPanel'
import { TargetSizePanel } from './components/panels/TargetSizePanel'
import { ConvertPanel } from './components/panels/ConvertPanel'
import { ResizePanel } from './components/panels/ResizePanel'
import { DpiPanel } from './components/panels/DpiPanel'
import { GifPanel } from './components/panels/GifPanel'
import { ClipPanel } from './components/panels/ClipPanel'
import { WatermarkPanel } from './components/panels/WatermarkPanel'
import { FilterPanel } from './components/panels/FilterPanel'
import { RemoveBgPanel } from './components/panels/RemoveBgPanel'
import { Base64Panel } from './components/panels/Base64Panel'
import { SplitPanel } from './components/panels/SplitPanel'
import { SvgPanel } from './components/panels/SvgPanel'
import { TaskList } from './components/TaskList'
import { buildSpec, loadUiSettings, saveUiSettings, type UiSettings } from './components/ui-settings'
import { useTaskStore } from './store/useTaskStore'
import { formatBytes, formatRatio } from './utils/format'
import { saveBlob } from './utils/download'
import { zipBlobs } from './utils/zip'
import type { ModeId } from './core/types'
import './photo.css'

const VALID_MODES: ReadonlySet<ModeId> = new Set([
  'compress',
  'target-size',
  'convert',
  'resize',
  'dpi',
  'split',
  'gif',
  'clip',
  'watermark',
  'filter',
  'base64',
  'svg',
  'remove-bg',
])

const DEFAULT_MODE: ModeId = 'resize'
const STANDALONE_MODES = new Set<ModeId>(['base64', 'split', 'svg'])

export default function PhotoPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const paramMode = searchParams.get('mode') as ModeId | null
  const mode: ModeId = paramMode && VALID_MODES.has(paramMode) ? paramMode : DEFAULT_MODE
  const [settings, setSettings] = useState<UiSettings>(loadUiSettings)
  const [notice, setNotice] = useState('')
  const [zipPercent, setZipPercent] = useState<number | null>(null)
  const [lastRunSpecKey, setLastRunSpecKey] = useState('')

  const { tasks, running, addFiles, removeTask, clearAll, startAll } = useTaskStore()
  const consumePhotoFiles = useWorkbenchTransfer((s) => s.consumePhotoFiles)
  const firstPreviewTask = tasks.find((t) => t.previewUrl) ?? null
  const firstPreviewUrl = firstPreviewTask?.previewUrl ?? null

  useEffect(() => {
    const incoming = consumePhotoFiles()
    if (incoming.length > 0) addFiles(incoming)
  }, [consumePhotoFiles, addFiles])

  const handleModeChange = (next: ModeId) => {
    setSearchParams(next === DEFAULT_MODE ? {} : { mode: next }, { replace: true })
  }

  const patch = (p: Partial<UiSettings>) =>
    setSettings((s) => {
      const next = { ...s, ...p }
      saveUiSettings(next)
      return next
    })

  const currentSpec = buildSpec(mode, settings)
  const currentSpecKey = JSON.stringify(currentSpec)
  const doneTasks = tasks.filter((t) => t.status === 'done' && t.result)
  const specDirty = doneTasks.length > 0 && lastRunSpecKey !== '' && lastRunSpecKey !== currentSpecKey
  const totalIn = tasks.reduce((acc, t) => acc + t.size, 0)
  const totalOut = doneTasks.reduce((acc, t) => acc + (t.result?.size ?? 0), 0)

  const handleFiles = (files: File[]) => {
    const added = addFiles(files)
    if (added < files.length) setNotice('一次最多处理 100 张，超出部分已忽略')
    else if (added > 0) setNotice('')
  }

  const handleStart = () => {
    setNotice('')
    setLastRunSpecKey(currentSpecKey)
    void startAll(currentSpec)
  }

  const handleZip = async () => {
    if (doneTasks.length === 0) return
    setZipPercent(0)
    try {
      const blob = await zipBlobs(
        doneTasks.map((t) => ({ name: t.result!.outName, blob: t.result!.blob })),
        (p) => setZipPercent(Math.round(p)),
      )
      saveBlob(blob, 'KOKA-Studio-打包.zip')
    } finally {
      setZipPercent(null)
    }
  }

  return (
    <div className="photo-scope animate-fade-in">
      <div className="photo-hero">
        <div>
          <h1 className="photo-hero-title">图片工坊</h1>
          <p className="photo-hero-sub">
            修改尺寸与 DPI · 图片裁剪 · 网格切图 · 压缩到指定大小 · 格式互转与 SVG · GIF 压缩 · 水印滤镜 · 智能抠图
          </p>
        </div>
      </div>

      <section className="main-card">
        <ModeTabs mode={mode} onChange={handleModeChange} />

        {!STANDALONE_MODES.has(mode) && (
          <DropZone mode={mode} onFiles={handleFiles} onReject={setNotice} />
        )}
        {notice && (
          <p className="task-note" style={{ marginTop: -8, marginBottom: 14 }}>
            <AlertTriangle size={14} /> {notice}
          </p>
        )}

        {mode === 'compress' && <CompressPanel settings={settings} onChange={patch} />}
        {mode === 'target-size' && <TargetSizePanel settings={settings} onChange={patch} />}
        {mode === 'convert' && <ConvertPanel settings={settings} onChange={patch} />}
        {mode === 'resize' && <ResizePanel settings={settings} onChange={patch} />}
        {mode === 'dpi' && <DpiPanel settings={settings} onChange={patch} />}
        {mode === 'gif' && <GifPanel settings={settings} onChange={patch} />}
        {mode === 'clip' && <ClipPanel settings={settings} onChange={patch} previewSrc={firstPreviewUrl} />}
        {mode === 'watermark' && <WatermarkPanel settings={settings} onChange={patch} />}
        {mode === 'filter' && <FilterPanel settings={settings} onChange={patch} />}
        {mode === 'remove-bg' && <RemoveBgPanel settings={settings} onChange={patch} />}
        {mode === 'base64' && <Base64Panel />}
        {mode === 'split' && (
          <SplitPanel fallbackSrc={firstPreviewUrl} fallbackName={firstPreviewTask?.name} />
        )}
        {mode === 'svg' && <SvgPanel />}

        {!STANDALONE_MODES.has(mode) && tasks.length > 0 && (
          <div className="batch-bar">
            <div className="batch-stats">
              共 <strong>{tasks.length}</strong> 张 · 原始合计 {formatBytes(totalIn)}
              {doneTasks.length > 0 && (
                <>
                  {' '}
                  → 输出 {formatBytes(totalOut)} <strong>{formatRatio(totalIn, totalOut)}</strong>（已完成{' '}
                  {doneTasks.length} 张）
                </>
              )}
            </div>
            {zipPercent !== null && <span className="zip-progress">打包中 {zipPercent}%</span>}
            <div className="batch-actions">
              <button type="button" className="glossy-btn" disabled={running} onClick={handleStart}>
                <Play size={14} />
                {running ? '处理中…' : specDirty ? '重新处理' : '开始处理'}
              </button>
              <button
                type="button"
                className="glossy-btn secondary"
                disabled={doneTasks.length === 0 || zipPercent !== null}
                onClick={handleZip}
              >
                <Archive size={14} />
                打包下载 ZIP
              </button>
              <button
                type="button"
                className="glossy-btn ghost small"
                disabled={running}
                onClick={clearAll}
              >
                <Trash2 size={14} />
                清空
              </button>
            </div>
          </div>
        )}

        {!STANDALONE_MODES.has(mode) && specDirty && !running && (
          <p className="task-note" style={{ marginTop: -6, marginBottom: 12 }}>
            <AlertTriangle size={14} /> 参数或功能模式已变更，请点击「重新处理」应用最新设置，避免误下载旧结果
          </p>
        )}

        {!STANDALONE_MODES.has(mode) && <TaskList tasks={tasks} onRemove={removeTask} />}
      </section>

      <footer className="photo-footer">
        支持单批 100 张图片并行处理 · WebAssembly 本地运算 · 图片不经过任何服务器
      </footer>
    </div>
  )
}
