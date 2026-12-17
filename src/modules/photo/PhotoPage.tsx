import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { AlertTriangle, Archive, Download, Loader2, Play, UploadCloud } from 'lucide-react'
import { useWorkbenchTransfer } from '../../shared/workbenchTransfer'
import { ModeTabs } from './components/ModeTabs'
import { MODE_META } from './components/modeMeta'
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
import { WorkbenchStage } from './components/WorkbenchStage'
import { buildSpec, loadUiSettings, saveUiSettings, type UiSettings } from './components/ui-settings'
import { useTaskStore } from './store/useTaskStore'
import { filterFilesForMode } from './utils/fileFilter'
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

function makePasteName(file: File, index: number): File {
  if (file.name && file.name !== 'image.png' && file.name !== 'blob') return file
  const ext = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
  const now = new Date()
  const stamp = [now.getHours(), now.getMinutes(), now.getSeconds()]
    .map((n) => String(n).padStart(2, '0'))
    .join('')
  const suffix = index > 0 ? `-${index + 1}` : ''
  return new File([file], `粘贴图片-${stamp}${suffix}.${ext}`, { type: file.type || 'image/png' })
}

export default function PhotoPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const paramMode = searchParams.get('mode') as ModeId | null
  const mode: ModeId = paramMode && VALID_MODES.has(paramMode) ? paramMode : DEFAULT_MODE
  const isStandalone = STANDALONE_MODES.has(mode)
  const meta = MODE_META[mode]

  const [settings, setSettings] = useState<UiSettings>(loadUiSettings)
  const [notice, setNotice] = useState('')
  const [zipPercent, setZipPercent] = useState<number | null>(null)
  const [lastRunSpecKey, setLastRunSpecKey] = useState('')
  const [globalDragging, setGlobalDragging] = useState(false)

  const {
    tasks,
    selectedId,
    running,
    addFiles,
    selectTask,
    removeTask,
    clearAll,
    startAll,
    startPending,
  } = useTaskStore()
  const consumePhotoFiles = useWorkbenchTransfer((s) => s.consumePhotoFiles)

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? tasks[0] ?? null
  const firstPreviewTask = selectedTask?.previewUrl
    ? selectedTask
    : (tasks.find((t) => t.previewUrl) ?? null)
  const firstPreviewUrl = firstPreviewTask?.previewUrl ?? null
  const selectedAspect =
    selectedTask?.origWidth && selectedTask?.origHeight
      ? selectedTask.origWidth / selectedTask.origHeight
      : null

  const currentSpec = buildSpec(mode, settings)
  const currentSpecKey = JSON.stringify(currentSpec)
  const doneTasks = tasks.filter((t) => t.status === 'done' && t.result)
  const specDirty = doneTasks.length > 0 && lastRunSpecKey !== '' && lastRunSpecKey !== currentSpecKey

  const handleFiles = useCallback(
    (files: File[]) => {
      const added = addFiles(files)
      if (added < files.length) setNotice('一次最多处理 100 张，超出部分已忽略')
      else if (added > 0) setNotice('')
      if (added > 0 && settings.autoProcess && !isStandalone) {
        const spec = buildSpec(mode, settings)
        setLastRunSpecKey(JSON.stringify(spec))
        void startPending(spec)
      }
    },
    [addFiles, isStandalone, mode, setLastRunSpecKey, setNotice, settings, startPending],
  )

  useEffect(() => {
    const incoming = consumePhotoFiles()
    if (incoming.length > 0) addFiles(incoming)
  }, [consumePhotoFiles, addFiles])

  // 全页拖放导入 + Ctrl+V 剪贴板粘贴图片（捕获阶段统一接管，绝不卡蒙层/绝不重复导入）
  useEffect(() => {
    if (isStandalone) return

    const hasFiles = (dt: DataTransfer | null) =>
      Boolean(dt && Array.from(dt.types).includes('Files'))

    const dismiss = () => setGlobalDragging(false)

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      setGlobalDragging(true)
    }
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
      setGlobalDragging(true)
    }
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      const leftWindow =
        e.relatedTarget === null ||
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight
      if (leftWindow) dismiss()
    }
    const onDrop = (e: DragEvent) => {
      dismiss()
      if (!e.dataTransfer?.files?.length) return
      e.preventDefault()
      const { accepted, rejectedMessage } = filterFilesForMode(mode, e.dataTransfer.files)
      if (rejectedMessage) setNotice(rejectedMessage)
      if (accepted.length > 0) handleFiles(accepted)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }
    const onPointerMove = (e: PointerEvent) => {
      // 无按键按下时不可能处于外部文件拖拽态，兜底瞬间清除任何残留蒙层
      if (e.buttons === 0) dismiss()
    }
    const onVisibilityChange = () => {
      if (document.hidden) dismiss()
    }
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      )
      if (files.length === 0) return
      e.preventDefault()
      const named = files.map((f, idx) => makePasteName(f, idx))
      const { accepted, rejectedMessage } = filterFilesForMode(mode, named)
      if (rejectedMessage) setNotice(rejectedMessage)
      if (accepted.length > 0) handleFiles(accepted)
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop, true)
    window.addEventListener('dragend', dismiss)
    window.addEventListener('blur', dismiss)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointermove', onPointerMove)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('paste', onPaste)
    return () => {
      dismiss()
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop, true)
      window.removeEventListener('dragend', dismiss)
      window.removeEventListener('blur', dismiss)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('paste', onPaste)
    }
  }, [handleFiles, isStandalone, mode])

  const handleModeChange = (next: ModeId) => {
    setNotice('')
    setSearchParams(next === DEFAULT_MODE ? {} : { mode: next }, { replace: true })
  }

  const patch = (p: Partial<UiSettings>) =>
    setSettings((s) => {
      const next = { ...s, ...p }
      saveUiSettings(next)
      return next
    })

  const handleStart = () => {
    setNotice('')
    setLastRunSpecKey(currentSpecKey)
    void startAll(currentSpec)
  }

  const handleExport = async () => {
    if (doneTasks.length === 0) return
    if (doneTasks.length === 1) {
      const r = doneTasks[0].result!
      saveBlob(r.blob, r.outName)
      return
    }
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

  const primaryLabel = running
    ? `处理中 (${doneTasks.length}/${tasks.length})…`
    : tasks.length === 0
      ? '请先导入图片'
      : specDirty
        ? `重新处理${tasks.length > 1 ? `（${tasks.length} 张）` : ''}`
        : `开始处理${tasks.length > 1 ? `（${tasks.length} 张）` : ''}`

  return (
    <div className="photo-scope animate-fade-in">
      <div className={`photo-workbench${isStandalone ? ' is-standalone' : ''}`}>
        <ModeTabs mode={mode} onChange={handleModeChange} />

        {isStandalone ? (
          <main className="photo-standalone-main">
            <div className="standalone-header">
              <h1 className="standalone-title">{meta.label}</h1>
              <p className="standalone-desc">{meta.desc}</p>
            </div>
            <div className="standalone-body">
              {mode === 'base64' && <Base64Panel />}
              {mode === 'split' && (
                <SplitPanel fallbackSrc={firstPreviewUrl} fallbackName={firstPreviewTask?.name} />
              )}
              {mode === 'svg' && <SvgPanel />}
            </div>
          </main>
        ) : (
          <>
            <WorkbenchStage
              mode={mode}
              settings={settings}
              spec={currentSpec}
              specDirty={specDirty}
              tasks={tasks}
              selectedId={selectedTask?.id ?? null}
              running={running}
              notice={notice}
              onChangeSettings={patch}
              onFiles={handleFiles}
              onReject={setNotice}
              onSelect={selectTask}
              onRemove={removeTask}
              onClear={clearAll}
            />

            <aside className="photo-inspector" aria-label="参数设置">
              <div className="inspector-header">
                <div className="inspector-title-row">
                  <h2 className="inspector-title">{meta.label}</h2>
                  <span className="inspector-group-pill">{meta.group}</span>
                </div>
                <p className="inspector-desc">{meta.desc}</p>
              </div>

              <div className="inspector-body">
                {mode === 'compress' && <CompressPanel settings={settings} onChange={patch} />}
                {mode === 'target-size' && <TargetSizePanel settings={settings} onChange={patch} />}
                {mode === 'convert' && <ConvertPanel settings={settings} onChange={patch} />}
                {mode === 'resize' && <ResizePanel settings={settings} onChange={patch} />}
                {mode === 'dpi' && <DpiPanel settings={settings} onChange={patch} />}
                {mode === 'gif' && <GifPanel settings={settings} onChange={patch} />}
                {mode === 'clip' && (
                  <ClipPanel settings={settings} onChange={patch} imgAspect={selectedAspect} />
                )}
                {mode === 'watermark' && <WatermarkPanel settings={settings} onChange={patch} />}
                {mode === 'filter' && <FilterPanel settings={settings} onChange={patch} />}
                {mode === 'remove-bg' && <RemoveBgPanel settings={settings} onChange={patch} />}
              </div>

              <div className="inspector-footer">
                {specDirty && !running && (
                  <div className="inspector-dirty-banner">
                    <AlertTriangle size={13} />
                    <span>参数已变更，点击下方重新处理生效</span>
                  </div>
                )}

                <label className="auto-run-row">
                  <input
                    type="checkbox"
                    checked={settings.autoProcess}
                    onChange={(e) => patch({ autoProcess: e.target.checked })}
                  />
                  <span>拖入图片后自动开始处理</span>
                </label>

                <button
                  type="button"
                  className="glossy-btn full-width"
                  disabled={running || tasks.length === 0}
                  onClick={handleStart}
                >
                  {running ? <Loader2 size={15} className="spin" /> : <Play size={15} />}
                  {primaryLabel}
                </button>

                {doneTasks.length > 0 && (
                  <button
                    type="button"
                    className="glossy-btn secondary full-width"
                    disabled={zipPercent !== null}
                    onClick={() => void handleExport()}
                  >
                    {doneTasks.length === 1 ? <Download size={15} /> : <Archive size={15} />}
                    {zipPercent !== null
                      ? `正在打包 ZIP (${zipPercent}%)…`
                      : doneTasks.length === 1
                        ? '下载图片'
                        : `打包下载 ZIP（${doneTasks.length} 张）`}
                  </button>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {globalDragging && !isStandalone && (
        <div
          className="photo-drop-overlay"
          onClick={() => setGlobalDragging(false)}
          aria-hidden="true"
        >
          <div className="photo-drop-overlay-card">
            <UploadCloud size={34} />
            <strong>松手即可导入到「{meta.label}」</strong>
            <span>单批支持最多 100 张 · 纯本地处理绝不上传</span>
          </div>
        </div>
      )}
    </div>
  )
}
