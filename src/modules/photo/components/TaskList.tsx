import { useState } from 'react'
import { useNavigate } from 'react-router'
import { AlertTriangle, Download, Eraser, Eye, FileImage, LayoutGrid, Loader2, X } from 'lucide-react'
import { useWorkbenchTransfer } from '../../../shared/workbenchTransfer'
import type { TaskItem as TaskItemType } from '../store/useTaskStore'
import { formatBytes, formatRatio } from '../utils/format'
import { saveBlob } from '../utils/download'
import { PreviewDialog } from './PreviewDialog'

function TaskItem({ task, onRemove }: { task: TaskItemType; onRemove: () => void }) {
  const navigate = useNavigate()
  const sendToEraser = useWorkbenchTransfer((s) => s.sendToEraser)
  const sendToCollage = useWorkbenchTransfer((s) => s.sendToCollage)
  const r = task.result
  const [previewOpen, setPreviewOpen] = useState(false)
  const canPreview = Boolean(r?.url) || Boolean(task.previewUrl)

  const handleHandoff = (dest: 'eraser' | 'collage') => {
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

  return (
    <div className="task-item">
      <button
        type="button"
        className="task-thumb-btn"
        disabled={!canPreview}
        title={canPreview ? '查看大图' : '无法预览'}
        onClick={() => setPreviewOpen(true)}
      >
        {task.previewUrl ? (
          <img className="task-thumb" src={task.previewUrl} alt={task.name} />
        ) : (
          <div className="task-thumb task-thumb-placeholder">
            <FileImage size={18} />
          </div>
        )}
      </button>

      <div className="task-info">
        <div className="task-name" title={task.name}>
          {task.name}
        </div>
        <div className="task-meta">
          <span>{formatBytes(task.size)}</span>
          {task.status === 'pending' && <span className="badge status-pending">待处理</span>}
          {task.status === 'running' && (
            <span className="badge status-running">
              <Loader2 size={12} className="spin" /> {task.progressLabel || '处理中'}
            </span>
          )}
          {task.status === 'done' && r && (
            <>
              <span>→</span>
              <span>{formatBytes(r.size)}</span>
              <span className={`badge ${r.size <= task.size ? 'shrink' : 'grow'}`}>
                {formatRatio(task.size, r.size)}
              </span>
              {r.meta.width > 0 && r.meta.originalWidth > 0 && (
                <span>
                  {r.meta.originalWidth}×{r.meta.originalHeight} → {r.meta.width}×{r.meta.height}
                </span>
              )}
              {r.meta.dpi !== undefined && (
                <span className="badge dpi-badge">
                  {r.meta.originalDpi != null
                    ? `${Math.round(r.meta.originalDpi)} → ${r.meta.dpi} DPI`
                    : `${r.meta.dpi} DPI`}
                </span>
              )}
              {r.meta.format.toUpperCase() && <span>{r.meta.format.toUpperCase()}</span>}
            </>
          )}
          {task.status === 'error' && <span className="badge status-error">失败</span>}
        </div>
        {r?.meta.note && (
          <div className="task-note">
            <AlertTriangle size={12} /> {r.meta.note}
          </div>
        )}
        {task.error && <div className="task-error">{task.error}</div>}
      </div>

      <div className="task-actions">
        {task.status === 'done' && r && (
          <>
            <button type="button" className="icon-btn" title="发送到框选消除" onClick={() => handleHandoff('eraser')}>
              <Eraser size={14} />
            </button>
            <button type="button" className="icon-btn" title="发送到拼图工坊" onClick={() => handleHandoff('collage')}>
              <LayoutGrid size={14} />
            </button>
            <button type="button" className="icon-btn" title="预览" onClick={() => setPreviewOpen(true)}>
              <Eye size={15} />
            </button>
            <button
              type="button"
              className="icon-btn"
              title="下载"
              onClick={() => saveBlob(r.blob, r.outName)}
            >
              <Download size={15} />
            </button>
          </>
        )}
        <button type="button" className="icon-btn" title="移除" onClick={onRemove}>
          <X size={15} />
        </button>
      </div>

      {previewOpen && <PreviewDialog task={task} onClose={() => setPreviewOpen(false)} />}
    </div>
  )
}

export function TaskList({
  tasks,
  onRemove,
}: {
  tasks: TaskItemType[]
  onRemove: (id: string) => void
}) {
  if (tasks.length === 0) return null
  return (
    <div className="task-list">
      {tasks.map((t) => (
        <TaskItem key={t.id} task={t} onRemove={() => onRemove(t.id)} />
      ))}
    </div>
  )
}
