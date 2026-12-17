import type { PanelProps } from './common'

const RATIOS: {
  id: 'free' | '1:1' | '4:3' | '3:4' | '16:9' | '9:16'
  label: string
  w: number
  h: number
  aspect?: number
}[] = [
  { id: 'free', label: '自由', w: 80, h: 80 },
  { id: '1:1', label: '1:1 方形', w: 70, h: 70, aspect: 1 },
  { id: '4:3', label: '4:3 横版', w: 80, h: 60, aspect: 4 / 3 },
  { id: '3:4', label: '3:4 竖版', w: 60, h: 80, aspect: 3 / 4 },
  { id: '16:9', label: '16:9 宽屏', w: 90, h: 50, aspect: 16 / 9 },
  { id: '9:16', label: '9:16 手机', w: 50, h: 90, aspect: 9 / 16 },
]

function Slider({
  label,
  value,
  min,
  max,
  suffix,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  suffix: string
  onChange: (v: number) => void
}) {
  return (
    <div className="field">
      <div className="field-head">
        <span className="field-label">{label}</span>
        <span className="range-value">
          {value}
          {suffix}
        </span>
      </div>
      <input
        className="glass-range"
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}

/** 图片裁剪：比例预设 + 百分比精调（可视化拖拽选区位于左侧主画布） */
export function ClipPanel({
  settings,
  onChange,
  imgAspect,
}: PanelProps & { imgAspect?: number | null }) {
  const pickRatio = (id: (typeof RATIOS)[number]['id']) => {
    const r = RATIOS.find((x) => x.id === id)
    if (!r) return
    let nextW = r.w
    let nextH = r.h
    // 若已加载预览图，按真实像素宽高比换算百分比，确保 1:1/4:3/16:9 裁出精确比例
    if (r.aspect && imgAspect && imgAspect > 0) {
      const targetOverImg = r.aspect / imgAspect
      if (targetOverImg >= 1) {
        nextW = 86
        nextH = Math.max(10, Math.min(100, Math.round(nextW / targetOverImg)))
      } else {
        nextH = 86
        nextW = Math.max(10, Math.min(100, Math.round(nextH * targetOverImg)))
      }
    }
    onChange({
      clipRatio: id,
      clipW: nextW,
      clipH: nextH,
      clipX: Math.round((100 - nextW) / 2),
      clipY: Math.round((100 - nextH) / 2),
    })
  }

  return (
    <div className="panel clip-panel">
      <div className="field">
        <span className="field-label">裁剪比例</span>
        <div className="preset-row">
          {RATIOS.map((r) => (
            <button
              key={r.id}
              type="button"
              className={`preset-chip${settings.clipRatio === r.id ? ' active' : ''}`}
              onClick={() => pickRatio(r.id)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>
      <Slider
        label="裁剪宽度"
        value={settings.clipW}
        min={10}
        max={100}
        suffix="%"
        onChange={(clipW) =>
          onChange({ clipW, clipX: Math.min(settings.clipX, 100 - clipW), clipRatio: 'free' })
        }
      />
      <Slider
        label="裁剪高度"
        value={settings.clipH}
        min={10}
        max={100}
        suffix="%"
        onChange={(clipH) =>
          onChange({ clipH, clipY: Math.min(settings.clipY, 100 - clipH), clipRatio: 'free' })
        }
      />
      <Slider
        label="水平位置"
        value={settings.clipX}
        min={0}
        max={100}
        suffix="%"
        onChange={(clipX) => onChange({ clipX })}
      />
      <Slider
        label="垂直位置"
        value={settings.clipY}
        min={0}
        max={100}
        suffix="%"
        onChange={(clipY) => onChange({ clipY })}
      />
      <div className="field">
        <span className="field-note">
          可直接在左侧大画布拖动裁剪框定位；多图批量处理时按相同相对比例自动裁剪。
        </span>
      </div>
    </div>
  )
}
