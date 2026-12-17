import { DpiNumberInput, DpiPresetChips, type PanelProps } from './common'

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
          <DpiNumberInput value={settings.dpi} onChange={(dpi) => onChange({ dpi })} />
          <span className="input-suffix">DPI</span>
        </div>
        <span className="field-note">
          仅支持 JPG / PNG；同步写入 pHYs / JFIF / EXIF / Photoshop APP13 / XMP 元数据，兼容 Windows、Photoshop 与 CorelDRAW，不重压缩、零画质损失
        </span>
      </div>
    </div>
  )
}
