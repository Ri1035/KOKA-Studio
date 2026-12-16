import { useState } from 'react'
import { History, Trash2, X } from 'lucide-react'
import { getHistory, clearHistory, removeHistory, getHistoryStats, type HistoryRecord } from '../lib/history'
import { formatFileSize } from '../lib/utils'

interface Props {
  onClose: () => void
}

export default function HistoryPanel({ onClose }: Props) {
  const [records, setRecords] = useState<HistoryRecord[]>(() => getHistory())
  const stats = getHistoryStats()

  const handleClear = () => {
    clearHistory()
    setRecords([])
  }

  const handleRemove = (id: string) => {
    removeHistory(id)
    setRecords(getHistory())
  }

  const formatTime = (ts: number) =>
    new Date(ts).toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })

  return (
    <div className="ks-modal-backdrop animate-fade-in" onClick={onClose}>
      <div
        className="card w-full max-w-2xl max-h-[80vh] flex flex-col animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between p-5"
          style={{ borderBottom: '1px solid var(--ks-border)' }}
        >
          <div>
            <h2 className="text-lg font-bold" style={{ margin: 0 }}>
              处理历史
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ks-text-secondary)', marginBottom: 0 }}>
              共 {records.length} 条记录 · 成功 {stats.success} · 失败 {stats.failed} · 处理总量{' '}
              {formatFileSize(stats.totalInputSize)}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {records.length > 0 && (
              <button
                type="button"
                onClick={handleClear}
                className="btn-ghost text-sm"
                style={{ color: 'var(--ks-danger)' }}
              >
                <Trash2 size={14} /> 清空
              </button>
            )}
            <button type="button" onClick={onClose} className="btn-ghost text-sm" aria-label="关闭">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {records.length === 0 ? (
            <div className="text-center py-12" style={{ color: 'var(--ks-text-tertiary)' }}>
              <History size={32} style={{ margin: '0 auto 10px' }} />
              <p style={{ margin: 0 }}>暂无处理记录</p>
            </div>
          ) : (
            <div className="space-y-2">
              {records.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center gap-3 p-3 rounded-xl group"
                  style={{ background: 'var(--ks-bg-subtle)', border: '1px solid var(--ks-border)' }}
                >
                  <div
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{
                      background:
                        r.status === 'success'
                          ? 'var(--ks-success)'
                          : r.status === 'failed'
                            ? 'var(--ks-danger)'
                            : '#f59e0b',
                    }}
                  />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate" style={{ margin: 0 }}>
                      {r.toolName}
                    </p>
                    <p className="text-xs truncate" style={{ color: 'var(--ks-text-secondary)', margin: 0 }}>
                      {r.inputFileName}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0" style={{ color: 'var(--ks-text-secondary)' }}>
                    <p className="text-xs" style={{ margin: 0 }}>
                      {formatTime(r.createdAt)}
                    </p>
                    {r.outputFileSize && (
                      <p className="text-xs" style={{ margin: 0 }}>
                        {formatFileSize(r.outputFileSize)}
                      </p>
                    )}
                    {r.duration && (
                      <p className="text-xs" style={{ margin: 0 }}>
                        {(r.duration / 1000).toFixed(1)}s
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemove(r.id)}
                    className="opacity-0 group-hover:opacity-100 transition-opacity p-1"
                    style={{ color: 'var(--ks-text-tertiary)' }}
                    title="移除"
                  >
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
