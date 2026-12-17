import { useRef, useState } from 'react'
import { RESIZE_PX_PRESETS } from '../ui-settings'
import { DpiOption, FormatSelect, type PanelProps } from './common'

/** 支持自由清空与键入的像素数值输入框（外部点预设时自动同步） */
function PxNumberInput({
  value,
  ariaLabel,
  onFocusCapture,
  onChange,
}: {
  value?: number
  ariaLabel: string
  onFocusCapture?: () => void
  onChange: (next: number | undefined) => void
}) {
  const [draft, setDraft] = useState<{ base: number | undefined; text: string } | null>(null)
  const display =
    draft && draft.base === value ? draft.text : value !== undefined ? String(value) : ''

  const commit = () => {
    if (!draft || draft.base !== value) {
      setDraft(null)
      return
    }
    const trimmed = draft.text.trim()
    setDraft(null)
    if (trimmed === '') {
      if (value !== undefined) onChange(undefined)
      return
    }
    const n = Number(trimmed)
    const next = Number.isFinite(n) && n >= 1 ? Math.round(n) : value
    if (next !== value) onChange(next)
  }

  return (
    <input
      className="glass-input"
      type="number"
      inputMode="numeric"
      min={1}
      placeholder="自动"
      aria-label={ariaLabel}
      value={display}
      onFocus={() => {
        onFocusCapture?.()
        setDraft({ base: value, text: value !== undefined ? String(value) : '' })
      }}
      onChange={(e) => {
        const raw = e.target.value
        if (raw.trim() === '') {
          setDraft({ base: value, text: '' })
          return
        }
        const n = Number(raw)
        if (Number.isFinite(n) && n >= 1) {
          const next = Math.round(n)
          setDraft({ base: next, text: raw })
          if (next !== value) onChange(next)
        } else {
          setDraft({ base: value, text: raw })
        }
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          commit()
          e.currentTarget.blur()
        }
      }}
    />
  )
}

/** 修改宽高 px / 分辨率（百分比） */
export function ResizePanel({ settings, onChange }: PanelProps) {
  const s = settings
  const lockedRatioRef = useRef<number | null>(
    s.width && s.height ? s.width / s.height : 1,
  )

  const captureRatio = () => {
    lockedRatioRef.current = s.width && s.height ? s.width / s.height : null
  }

  const handlePreset = (px: number) => {
    lockedRatioRef.current = 1
    onChange({ width: px, height: px })
  }

  const handleWidthChange = (nextW: number | undefined) => {
    if (nextW === undefined) {
      onChange({ width: undefined })
      return
    }
    if (s.keepRatio && lockedRatioRef.current !== null) {
      onChange({
        width: nextW,
        height: Math.max(1, Math.round(nextW / lockedRatioRef.current)),
      })
      return
    }
    onChange({ width: nextW })
  }

  const handleHeightChange = (nextH: number | undefined) => {
    if (nextH === undefined) {
      onChange({ height: undefined })
      return
    }
    if (s.keepRatio && lockedRatioRef.current !== null) {
      onChange({
        width: Math.max(1, Math.round(nextH * lockedRatioRef.current)),
        height: nextH,
      })
      return
    }
    onChange({ height: nextH })
  }

  return (
    <div className="panel">
      <div className="field">
        <span className="field-label">缩放方式</span>
        <div className="preset-row">
          <button
            type="button"
            className={`preset-chip${s.resizeMode === 'px' ? ' active' : ''}`}
            onClick={() => onChange({ resizeMode: 'px' })}
          >
            按像素
          </button>
          <button
            type="button"
            className={`preset-chip${s.resizeMode === 'percent' ? ' active' : ''}`}
            onClick={() => onChange({ resizeMode: 'percent' })}
          >
            按百分比
          </button>
        </div>
      </div>

      {s.resizeMode === 'percent' ? (
        <div className="field">
          <span className="field-label">缩放比例</span>
          <div className="input-row">
            <input
              className="glass-range"
              type="range"
              min={1}
              max={200}
              value={s.percent}
              onChange={(e) => onChange({ percent: Number(e.target.value) })}
            />
            <span className="range-value">{s.percent}%</span>
          </div>
        </div>
      ) : (
        <>
          <div className="field">
            <span className="field-label">像素预设</span>
            <div className="preset-row">
              {RESIZE_PX_PRESETS.map((px) => (
                <button
                  key={px}
                  type="button"
                  className={`preset-chip${s.width === px && s.height === px ? ' active' : ''}`}
                  onClick={() => handlePreset(px)}
                >
                  {px} × {px}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">宽 × 高（px）</span>
            <div className="input-row">
              <PxNumberInput
                value={s.width}
                ariaLabel="宽度 px"
                onFocusCapture={captureRatio}
                onChange={handleWidthChange}
              />
              <span className="input-suffix">×</span>
              <PxNumberInput
                value={s.height}
                ariaLabel="高度 px"
                onFocusCapture={captureRatio}
                onChange={handleHeightChange}
              />
              <span className="input-suffix">px</span>
            </div>
            <label className="check-row">
              <input
                type="checkbox"
                checked={s.keepRatio}
                onChange={(e) => {
                  const checked = e.target.checked
                  if (checked) {
                    lockedRatioRef.current = s.width && s.height ? s.width / s.height : null
                  }
                  onChange({ keepRatio: checked })
                }}
              />
              锁定纵横比（改宽同步改高，输出保持原图比例不拉伸）
            </label>
          </div>
        </>
      )}

      <div className="field">
        <span className="field-label">输出格式</span>
        <FormatSelect value={s.outputFormat} onChange={(outputFormat) => onChange({ outputFormat })} />
      </div>
      <DpiOption settings={s} onChange={onChange} />
    </div>
  )
}
