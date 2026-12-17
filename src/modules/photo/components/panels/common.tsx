import { useState } from 'react'
import type { FormatId } from '../../core/types'
import { DPI_PRESETS, MAX_DPI, clampDpi, type UiSettings } from '../ui-settings'

export interface PanelProps {
  settings: UiSettings
  onChange: (patch: Partial<UiSettings>) => void
}

const FORMAT_OPTIONS: { value: FormatId | 'original'; label: string }[] = [
  { value: 'original', label: '保持原格式' },
  { value: 'jpeg', label: 'JPG' },
  { value: 'png', label: 'PNG' },
  { value: 'webp', label: 'WebP' },
  { value: 'avif', label: 'AVIF' },
]

export function FormatSelect({
  value,
  onChange,
  allowOriginal = true,
}: {
  value: FormatId | 'original'
  onChange: (v: FormatId | 'original') => void
  allowOriginal?: boolean
}) {
  return (
    <select
      className="glass-select"
      value={value}
      onChange={(e) => onChange(e.target.value as FormatId | 'original')}
    >
      {FORMAT_OPTIONS.filter((o) => allowOriginal || o.value !== 'original').map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

export function QualitySlider({
  value,
  onChange,
}: {
  value: number
  onChange: (v: number) => void
}) {
  return (
    <div className="input-row">
      <input
        className="glass-range"
        type="range"
        min={1}
        max={100}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="range-value">{value}</span>
    </div>
  )
}

/** 支持自由清空与键入的 DPI 数值输入框（外部点预设时通过 base 校验立即同步，避免退格瞬间回弹 800） */
export function DpiNumberInput({
  value,
  onChange,
}: {
  value: number
  onChange: (next: number) => void
}) {
  const [draft, setDraft] = useState<{ base: number; text: string } | null>(null)
  const display = draft && draft.base === value ? draft.text : String(value)

  const commit = () => {
    if (!draft || draft.base !== value) {
      setDraft(null)
      return
    }
    const trimmed = draft.text.trim()
    const num = trimmed === '' ? Number.NaN : Number(trimmed)
    const clamped = clampDpi(num, value)
    setDraft(null)
    if (clamped !== value) onChange(clamped)
  }

  return (
    <input
      className="glass-input"
      type="number"
      inputMode="numeric"
      min={1}
      max={MAX_DPI}
      value={display}
      onFocus={() => setDraft({ base: value, text: String(value) })}
      onChange={(e) => {
        const raw = e.target.value
        if (raw.trim() === '') {
          setDraft({ base: value, text: '' })
          return
        }
        const n = Number(raw)
        if (Number.isFinite(n) && n >= 1) {
          const next = clampDpi(n, value)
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

export function SizeInput({
  value,
  unit,
  onValue,
  onUnit,
}: {
  value: number
  unit: 'KB' | 'MB'
  onValue: (v: number) => void
  onUnit: (u: 'KB' | 'MB') => void
}) {
  const [draft, setDraft] = useState<{ base: number; text: string } | null>(null)
  const display = draft && draft.base === value ? draft.text : String(value)

  const commit = () => {
    if (!draft || draft.base !== value) {
      setDraft(null)
      return
    }
    const trimmed = draft.text.trim()
    const n = trimmed === '' ? Number.NaN : Number(trimmed)
    const next = Number.isFinite(n) && n >= 1 ? Math.round(n) : value
    setDraft(null)
    if (next !== value) onValue(next)
  }

  return (
    <div className="input-row">
      <input
        className="glass-input"
        type="number"
        inputMode="numeric"
        min={1}
        value={display}
        onFocus={() => setDraft({ base: value, text: String(value) })}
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
            if (next !== value) onValue(next)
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
      <select
        className="glass-select"
        value={unit}
        onChange={(e) => onUnit(e.target.value as 'KB' | 'MB')}
      >
        <option value="KB">KB</option>
        <option value="MB">MB</option>
      </select>
    </div>
  )
}

/** 预设 DPI 快捷选项（DPI 面板与附带选项共用） */
export function DpiPresetChips({
  dpi,
  onSelect,
}: {
  dpi: number
  onSelect: (next: number) => void
}) {
  return (
    <div className="preset-row">
      {DPI_PRESETS.map((d) => (
        <button
          key={d}
          type="button"
          className={`preset-chip${dpi === d ? ' active' : ''}`}
          onClick={() => onSelect(d)}
        >
          {d}
        </button>
      ))}
    </div>
  )
}

/** DPI 附带选项（压缩/转换/尺寸模式共用） */
export function DpiOption({ settings, onChange }: PanelProps) {
  return (
    <div className="field">
      <label className="check-row">
        <input
          type="checkbox"
          checked={settings.dpiEnabled}
          onChange={(e) => onChange({ dpiEnabled: e.target.checked })}
        />
        同时修改 DPI
      </label>
      {settings.dpiEnabled && (
        <div className="input-row">
          <DpiPresetChips dpi={settings.dpi} onSelect={(dpi) => onChange({ dpi })} />
          <DpiNumberInput value={settings.dpi} onChange={(dpi) => onChange({ dpi })} />
          <span className="input-suffix">DPI（仅 JPG/PNG 生效）</span>
        </div>
      )}
    </div>
  )
}
