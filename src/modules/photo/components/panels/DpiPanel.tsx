import { MAX_DPI, clampDpi } from '../ui-settings'
import { DpiPresetChips, type PanelProps } from './common'

/** 修改 DPI（无损字节补丁，不重压缩） */
export function DpiPanel({ settings, onChange }: PanelProps) {
  return (
    <div className="panel">
      <div className="field">
        <span className="field-label">DPI 预设</span>
        <DpiPresetChips dpi={settings.dpi} onSelect={(dpi) => onChange({ dpi })} />
      </div>
      <div className="field">
        <span className="field-label">自定义 DPI</span>
        <div className="input-row">
          <input
            className="glass-input"
            type="number"
            min={1}
            max={MAX_DPI}
            value={settings.dpi}
            onChange={(e) => onChange({ dpi: clampDpi(Number(e.target.value)) })}
          />
          <span className="input-suffix">DPI</span>
        </div>
        <span className="field-note">
          仅支持 JPG / PNG；直接修改文件元数据，不重新压缩、零画质损失
        </span>
      </div>
    </div>
  )
}
