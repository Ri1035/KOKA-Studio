import { useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react'
import { useNavigate } from 'react-router'
import {
  AlertTriangle,
  Download,
  Eraser,
  Expand,
  FileImage,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import { useWorkbenchTransfer } from '../../../shared/workbenchTransfer'
import { computeTargetSize } from '../core/resize'
import type { ModeId, TaskSpec } from '../core/types'
import type { TaskItem } from '../store/useTaskStore'
import { saveBlob } from '../utils/download'
import { acceptForMode, filterFilesForMode } from '../utils/fileFilter'
import { formatBytes, formatRatio } from '../utils/format'
import { DropZone } from './DropZone'
import { PreviewDialog } from './PreviewDialog'
import { SplitCompare } from './SplitCompare'
import { TaskList } from './TaskList'
import type { UiSettings } from './ui-settings'

type StageView = 'canvas' | 'list'
type CanvasCompare = 'after' | 'before' | 'split'

interface Props {
  mode: ModeId
  settings: UiSettings
  spec: TaskSpec
  specDirty: boolean
  tasks: TaskItem[]
  selectedId: string | null
  running: boolean
  notice: string
  onChangeSettings: (patch: Partial<UiSettings>) => void
  onFiles: (files: File[]) => void
  onReject: (msg: string) => void
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onClear: () => void
}

function watermarkPosStyle(pos: UiSettings['wmPosition'], marginPct: number): CSSProperties {
  const m = `${marginPct}%`
  switch (pos) {
    case 'tl':
      return { top: m, left: m }
    case 'tr':
      return { top: m, right: m }
    case 'bl':
      return { bottom: m, left: m }
    case 'br':
      return { bottom: m, right: m }
    case 'center':
      return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' }
  }
}

function HeroCropCanvas({
  src,
  settings,
  onChange,
}: {
  src: string
  settings: UiSettings
  onChange: (patch: Partial<UiSettings>) => void
}) {
  const boxRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  const leftPct = Math.max(0, Math.min(100 - settings.clipW, settings.clipX))
  const topPct = Math.max(0, Math.min(100 - settings.clipH, settings.clipY))

  const startDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: leftPct,
      originY: topPct,
    }
  }

  const moveDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = dragRef.current
    const box = boxRef.current
    if (!d || !box) return
    const rect = box.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    const dxPct = ((e.clientX - d.startX) / rect.width) * 100
    const dyPct = ((e.clientY - d.startY) / rect.height) * 100
    const nextX = Math.round(Math.max(0, Math.min(100 - settings.clipW, d.originX + dxPct)))
    const nextY = Math.round(Math.max(0, Math.min(100 - settings.clipH, d.originY + dyPct)))
    onChange({ clipX: nextX, clipY: nextY })
  }

  const endDrag = () => {
    dragRef.current = null
  }

  return (
    <div ref={boxRef} className="hero-crop-wrap">
      <img src={src} alt="裁剪画布" className="hero-img" draggable={false} />
      <div
        className="clip-box"
        style={{
          left: `${leftPct}%`,
          top: `${topPct}%`,
          width: `${settings.clipW}%`,
          height: `${settings.clipH}%`,
        }}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <span className="clip-box-label">
          拖动选区 · {settings.clipW}% × {settings.clipH}%
        </span>
      </div>
    </div>
  )
}

export function WorkbenchStage({
  mode,
  settings,
  spec,
  specDirty,
  tasks,
  selectedId,
  running,
  notice,
  onChangeSettings,
  onFiles,
  onReject,
  onSelect,
  onRemove,
  onClear,
}: Props) {
  const navigate = useNavigate()
  const sendToEraser = useWorkbenchTransfer((s) => s.sendToEraser)
  const sendToCollage = useWorkbenchTransfer((s) => s.sendToCollage)
  const addInputRef = useRef<HTMLInputElement>(null)
  const [view, setView] = useState<StageView>('canvas')
  const [compareState, setCompareState] = useState<{ taskId: string; mode: CanvasCompare }>({
    taskId: '',
    mode: 'after',
  })
  const [dialogTaskId, setDialogTaskId] = useState<string | null>(null)

  const doneTasks = tasks.filter((t) => t.status === 'done' && t.result)
  const totalIn = tasks.reduce((acc, t) => acc + t.size, 0)
  const totalOut = doneTasks.reduce((acc, t) => acc + (t.result?.size ?? 0), 0)

  const selectedTask = tasks.find((t) => t.id === selectedId) ?? tasks[0] ?? null
  const dialogTask = dialogTaskId ? tasks.find((t) => t.id === dialogTaskId) ?? null : null

  const compareMode: CanvasCompare =
    selectedTask && compareState.taskId === selectedTask.id ? compareState.mode : 'after'
  const setCompareMode = (next: CanvasCompare) => {
    if (!selectedTask) return
    setCompareState({ taskId: selectedTask.id, mode: next })
  }

  const handleAddFiles = (list: FileList | File[]) => {
    const { accepted, rejectedMessage } = filterFilesForMode(mode, list)
    if (rejectedMessage) onReject(rejectedMessage)
    if (accepted.length > 0) onFiles(accepted)
  }

  const handleHandoff = (task: TaskItem, dest: 'eraser' | 'collage') => {
    const r = task.result
    const file = r
      ? new File([r.blob], r.outName, { type: r.blob.type || 'image/png' })
      : task.file
    if (dest === 'eraser') {
      sendToEraser(file)
      navigate('/eraser')
    } else {
      sendToCollage(file)
      navigate('/collage')
    }
  }

  if (tasks.length === 0) {
    return (
      <section className="photo-stage">
        {notice && (
          <div className="stage-notice">
            <AlertTriangle size={14} /> {notice}
          </div>
        )}
        <DropZone mode={mode} onFiles={onFiles} onReject={onReject} />
      </section>
    )
  }

  const r = selectedTask?.result
  const hasBefore = Boolean(selectedTask?.previewUrl)
  const hasFreshResult = Boolean(r?.url) && !specDirty
  const hasAfter = Boolean(r?.url)
  const aspectChanged =
    r && r.meta.originalWidth > 0 && r.meta.originalHeight > 0 && r.meta.width > 0
      ? Math.abs(r.meta.originalWidth / r.meta.originalHeight - r.meta.width / r.meta.height) > 0.01
      : false
  const canSplit = hasBefore && hasFreshResult && !aspectChanged

  const estResize =
    selectedTask?.origWidth && selectedTask?.origHeight && spec.mode === 'resize' && spec.resize.enabled
      ? computeTargetSize(selectedTask.origWidth, selectedTask.origHeight, spec.resize)
      : null

  const showLivePreview = !hasFreshResult || compareMode === 'before'
  const showTopControls = Boolean(selectedTask && hasFreshResult && hasBefore)
  const liveFilterStyle: CSSProperties | undefined =
    mode === 'filter' && showLivePreview
      ? {
          filter: `brightness(${settings.ftBrightness}%) contrast(${settings.ftContrast}%) saturate(${settings.ftSaturation}%) blur(${settings.ftBlur}px)`,
        }
      : undefined

  return (
    <section className="photo-stage">
      <div className="stage-topbar">
        <div className="stage-stats">
          <span>
            共 <strong>{tasks.length}</strong> 张
          </span>
          <span className="stage-dot">·</span>
          <span>{formatBytes(totalIn)}</span>
          {doneTasks.length > 0 && (
            <>
              <span>→</span>
              <strong>{formatBytes(totalOut)}</strong>
              <span className={`badge ${totalOut <= totalIn ? 'shrink' : 'grow'}`}>
                {formatRatio(totalIn, totalOut)}
              </span>
              <span className="stage-done-count">
                已完成 {doneTasks.length}/{tasks.length}
              </span>
            </>
          )}
        </div>

        <div className="stage-top-actions">
          <div className="stage-view-toggle" role="tablist" aria-label="视图切换">
            <button
              type="button"
              className={`view-tab${view === 'canvas' ? ' active' : ''}`}
              onClick={() => setView('canvas')}
            >
              <ImageIcon size={13} /> 画布
            </button>
            <button
              type="button"
              className={`view-tab${view === 'list' ? ' active' : ''}`}
              onClick={() => setView('list')}
            >
              <List size={13} /> 列表
            </button>
          </div>

          <input
            ref={addInputRef}
            type="file"
            accept={acceptForMode(mode)}
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files) handleAddFiles(e.target.files)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className="stage-tool-btn"
            disabled={running}
            onClick={() => addInputRef.current?.click()}
          >
            <Plus size={14} /> 添加图片
          </button>
          <button
            type="button"
            className="stage-tool-btn ghost"
            disabled={running}
            onClick={onClear}
          >
            <Trash2 size={14} /> 清空
          </button>
        </div>
      </div>

      {notice && (
        <div className="stage-notice">
          <AlertTriangle size={14} /> {notice}
        </div>
      )}

      {view === 'list' ? (
        <div className="stage-list-scroll">
          <TaskList
            tasks={tasks}
            spec={spec}
            selectedId={selectedTask?.id ?? null}
            onSelect={(id) => onSelect(id)}
            onRemove={onRemove}
          />
        </div>
      ) : (
        <div className="stage-canvas-layout">
          <div className="hero-viewport">
            {showTopControls && selectedTask && (
              <div className="hero-top-controls">
                <div className="hero-pill-tabs" role="tablist" aria-label="对比模式">
                  <button
                    type="button"
                    className={`hero-pill-tab${compareMode === 'after' ? ' active' : ''}`}
                    onClick={() => setCompareMode('after')}
                  >
                    处理后
                  </button>
                  <button
                    type="button"
                    className={`hero-pill-tab${compareMode === 'before' ? ' active' : ''}`}
                    onClick={() => setCompareMode('before')}
                  >
                    原图
                  </button>
                  {canSplit && (
                    <button
                      type="button"
                      className={`hero-pill-tab${compareMode === 'split' ? ' active' : ''}`}
                      onClick={() => setCompareMode('split')}
                    >
                      拖拽对比
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  className="hero-zoom-btn"
                  title="全屏放大对比"
                  onClick={() => setDialogTaskId(selectedTask.id)}
                >
                  <Expand size={13} /> 放大
                </button>
              </div>
            )}

            <div className={`hero-surface${showTopControls ? ' has-top-controls' : ''}`}>
              {selectedTask ? (
                mode === 'clip' && selectedTask.previewUrl && showLivePreview ? (
                  <HeroCropCanvas
                    src={selectedTask.previewUrl}
                    settings={settings}
                    onChange={onChangeSettings}
                  />
                ) : hasFreshResult && compareMode === 'split' && selectedTask.previewUrl ? (
                  <SplitCompare
                    beforeSrc={selectedTask.previewUrl}
                    afterSrc={r!.url}
                    name={selectedTask.name}
                    className="hero-split"
                  />
                ) : hasAfter || selectedTask.previewUrl ? (
                  <div className="hero-media-frame">
                    <img
                      className="hero-img"
                      src={
                        hasFreshResult && compareMode !== 'before'
                          ? r!.url
                          : selectedTask.previewUrl || r!.url
                      }
                      alt={selectedTask.name}
                      style={liveFilterStyle}
                    />
                    {mode === 'watermark' && showLivePreview && settings.wmText.trim() && (
                      <span
                        className="hero-wm-preview"
                        style={{
                          ...watermarkPosStyle(settings.wmPosition, settings.wmMarginRatio),
                          color: settings.wmColor,
                          opacity: settings.wmOpacity / 100,
                          fontSize: `${Math.max(12, Math.round(settings.wmSizeRatio * 3.2))}px`,
                        }}
                      >
                        {settings.wmText}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="hero-fallback">
                    <FileImage size={40} />
                    <span>{selectedTask.name}</span>
                    <small>此格式暂不支持直接预览，点击右侧「开始处理」即可转换</small>
                  </div>
                )
              ) : null}

              {selectedTask?.status === 'running' && (
                <div className="hero-running-pill">
                  <Loader2 size={14} className="spin" />
                  <span>{selectedTask.progressLabel || '正在本地处理…'}</span>
                </div>
              )}
            </div>

            {selectedTask && (
              <div className="hero-bottom-bar">
                <div className="hero-info-meta">
                  <span className="hero-filename" title={selectedTask.name}>
                    {selectedTask.name}
                  </span>
                  {r && !specDirty ? (
                    <>
                      {r.meta.width > 0 && r.meta.originalWidth > 0 && (
                        <span className="hero-dim-pill done">
                          {r.meta.originalWidth}×{r.meta.originalHeight} → {r.meta.width}×{r.meta.height} px
                        </span>
                      )}
                      {r.meta.dpi !== undefined && (
                        <span className="badge dpi-badge">
                          {r.meta.originalDpi != null
                            ? `${Math.round(r.meta.originalDpi)} → ${r.meta.dpi} DPI`
                            : `${r.meta.dpi} DPI`}
                        </span>
                      )}
                      <span className="hero-size-delta">
                        {formatBytes(selectedTask.size)} → {formatBytes(r.size)} ({formatRatio(selectedTask.size, r.size)})
                      </span>
                    </>
                  ) : (
                    <>
                      {estResize && selectedTask.origWidth && selectedTask.origHeight ? (
                        <span className="hero-dim-pill est">
                          原图 {selectedTask.origWidth}×{selectedTask.origHeight} → 预计 {estResize.width}×
                          {estResize.height} px
                        </span>
                      ) : selectedTask.origWidth && selectedTask.origHeight ? (
                        <span className="hero-dim-pill">
                          {selectedTask.origWidth}×{selectedTask.origHeight} px
                        </span>
                      ) : null}
                      <span className="hero-size-delta">{formatBytes(selectedTask.size)}</span>
                    </>
                  )}
                </div>

                <div className="hero-quick-actions">
                  {r && (
                    <>
                      <button
                        type="button"
                        className="hero-action-btn primary"
                        onClick={() => saveBlob(r.blob, r.outName)}
                      >
                        <Download size={13} /> 下载此图
                      </button>
                      <button
                        type="button"
                        className="hero-action-btn"
                        title="发送到框选消除"
                        onClick={() => handleHandoff(selectedTask, 'eraser')}
                      >
                        <Eraser size={13} /> 框选消除
                      </button>
                      <button
                        type="button"
                        className="hero-action-btn"
                        title="发送到拼图工坊"
                        onClick={() => handleHandoff(selectedTask, 'collage')}
                      >
                        <LayoutGrid size={13} /> 发拼图
                      </button>
                    </>
                  )}
                  {!r && selectedTask.previewUrl && (
                    <button
                      type="button"
                      className="hero-action-btn"
                      onClick={() => setDialogTaskId(selectedTask.id)}
                    >
                      <Expand size={13} /> 看大图
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="filmstrip" aria-label="图片队列">
            {tasks.map((t) => {
              const active = t.id === selectedTask?.id
              const tr = t.result
              const cardEst =
                !tr && t.origWidth && t.origHeight && spec.mode === 'resize' && spec.resize.enabled
                  ? computeTargetSize(t.origWidth, t.origHeight, spec.resize)
                  : null
              return (
                <div
                  key={t.id}
                  className={`film-card${active ? ' active' : ''}`}
                  onClick={() => onSelect(t.id)}
                >
                  <div className="film-thumb-wrap">
                    {t.previewUrl ? (
                      <img className="film-thumb" src={tr?.url || t.previewUrl} alt={t.name} />
                    ) : (
                      <div className="film-thumb film-thumb-empty">
                        <FileImage size={18} />
                      </div>
                    )}
                    <span className={`film-status-dot ${t.status}`} />
                  </div>

                  <div className="film-meta">
                    <div className="film-name" title={t.name}>
                      {t.name}
                    </div>
                    <div className="film-sub">
                      {t.status === 'running' ? (
                        <span className="film-running">{t.progressLabel || '处理中…'}</span>
                      ) : t.status === 'error' ? (
                        <span className="film-err">{t.error || '处理失败'}</span>
                      ) : tr ? (
                        <>
                          {tr.meta.width > 0 ? `${tr.meta.width}×${tr.meta.height}` : formatBytes(tr.size)}
                          {tr.meta.dpi !== undefined ? ` · ${tr.meta.dpi} DPI` : ` · ${formatRatio(t.size, tr.size)}`}
                        </>
                      ) : cardEst ? (
                        `预计 ${cardEst.width}×${cardEst.height}`
                      ) : t.origWidth && t.origHeight ? (
                        `${t.origWidth}×${t.origHeight}`
                      ) : (
                        formatBytes(t.size)
                      )}
                    </div>
                  </div>

                  <div className="film-actions" onClick={(e) => e.stopPropagation()}>
                    {tr && (
                      <button
                        type="button"
                        className="film-icon-btn download"
                        title="下载此图"
                        onClick={() => saveBlob(tr.blob, tr.outName)}
                      >
                        <Download size={13} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="film-icon-btn"
                      title="移除"
                      onClick={() => onRemove(t.id)}
                    >
                      <X size={13} />
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {dialogTask && <PreviewDialog task={dialogTask} onClose={() => setDialogTaskId(null)} />}
    </section>
  )
}
