interface ProgressBarProps {
  progress: number
  label?: string
  showPercent?: boolean
  indeterminate?: boolean
}

export default function ProgressBar({ progress, label, showPercent = true, indeterminate = false }: ProgressBarProps) {
  const pct = Math.round(progress * 100)
  return (
    <div className="w-full">
      {(label || showPercent) && (
        <div className="flex justify-between text-xs mb-1.5" style={{ color: 'var(--ks-text-secondary)' }}>
          <span>{label || '处理中…'}</span>
          {showPercent && !indeterminate && <span style={{ fontVariantNumeric: 'tabular-nums' }}>{pct}%</span>}
          {indeterminate && <span>加载引擎中…</span>}
        </div>
      )}
      <div
        className="w-full h-2 rounded-full overflow-hidden relative"
        style={{ background: 'var(--ks-bg-muted)' }}
      >
        {indeterminate ? (
          <div
            className="h-full w-1/3 rounded-full animate-indeterminate"
            style={{ background: 'var(--ks-accent)' }}
          />
        ) : (
          <div
            className="h-full rounded-full transition-all duration-300 ease-out"
            style={{ width: `${pct}%`, background: 'var(--ks-accent)' }}
          />
        )}
      </div>
    </div>
  )
}
