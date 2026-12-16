import { useState } from 'react'
import { CheckCircle2, Download, Trash2, X } from 'lucide-react'
import { getErrorLogs, clearErrorLogs, exportErrorLogs, type ErrorLog } from '../lib/errorLog'
import { downloadBlob } from '../lib/utils'

interface Props {
  onClose: () => void
}

export default function ErrorLogPanel({ onClose }: Props) {
  const [logs, setLogs] = useState<ErrorLog[]>(() => getErrorLogs())
  const [expanded, setExpanded] = useState<string | null>(null)

  const handleClear = () => {
    clearErrorLogs()
    setLogs([])
  }

  const handleExport = () => {
    const data = exportErrorLogs()
    const blob = new Blob([data], { type: 'application/json' })
    downloadBlob(blob, `koka-studio-error-logs-${Date.now()}.json`)
  }

  const formatTime = (ts: number) => new Date(ts).toLocaleString('zh-CN')

  const typeStyle = (type: ErrorLog['type']) => {
    if (type === 'error') return { bg: 'var(--ks-danger-soft)', fg: 'var(--ks-danger)' }
    if (type === 'unhandledrejection') return { bg: 'var(--ks-warning-soft)', fg: 'var(--ks-warning)' }
    if (type === 'ffmpeg') return { bg: '#f2edff', fg: '#6e40c9' }
    return { bg: 'var(--ks-accent-soft)', fg: 'var(--ks-accent)' }
  }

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
              错误日志
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--ks-text-secondary)', marginBottom: 0 }}>
              {logs.length} 条记录（本地存储，最多保留 200 条）
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={handleExport} className="btn-ghost text-sm" disabled={logs.length === 0}>
              <Download size={14} /> 导出
            </button>
            {logs.length > 0 && (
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
          {logs.length === 0 ? (
            <div className="text-center py-12" style={{ color: 'var(--ks-text-tertiary)' }}>
              <CheckCircle2 size={32} style={{ margin: '0 auto 10px', color: 'var(--ks-success)' }} />
              <p style={{ margin: 0 }}>暂无错误记录</p>
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => {
                const st = typeStyle(log.type)
                return (
                  <div
                    key={log.id}
                    className="rounded-xl overflow-hidden"
                    style={{ background: 'var(--ks-bg-subtle)', border: '1px solid var(--ks-border)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setExpanded(expanded === log.id ? null : log.id)}
                      className="w-full p-3 text-left transition-colors"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <span className="badge" style={{ background: st.bg, color: st.fg, fontSize: 10 }}>
                          {log.type}
                        </span>
                        <span className="text-xs" style={{ color: 'var(--ks-text-tertiary)' }}>
                          {formatTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="text-sm line-clamp-1" style={{ margin: 0 }}>
                        {log.message}
                      </p>
                    </button>
                    {expanded === log.id && (
                      <div className="px-3 pb-3 pt-2" style={{ borderTop: '1px solid var(--ks-border)' }}>
                        {log.toolId && (
                          <p className="text-xs mb-1" style={{ color: 'var(--ks-text-secondary)' }}>
                            工具 ID: {log.toolId}
                          </p>
                        )}
                        {log.stack && (
                          <pre className="text-xs bg-gray-900 text-green-400 p-2 rounded-lg overflow-x-auto max-h-40">
                            {log.stack}
                          </pre>
                        )}
                        <p className="text-xs mt-2 truncate" style={{ color: 'var(--ks-text-tertiary)' }}>
                          UA: {log.userAgent}
                        </p>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
