import { useRef, type PointerEvent as ReactPointerEvent } from 'react'
import type { PanelProps } from './common'

const RATIOS: { id: 'free' | '1:1' | '4:3' | '3:4' | '16:9' | '9:16'; label: string; w: number; h: number }[] = [
  { id: 'free', label: '自由', w: 80, h: 80 },
  { id: '1:1', label: '1:1 方形', w: 70, h: 70 },
  { id: '4:3', label: '4:3 横版', w: 80, h: 60 },
  { id: '3:4', label: '3:4 竖版', w: 60, h: 80 },
  { id: '16:9', label: '16:9 宽屏', w: 90, h: 50 },
  { id: '9:16', label: '9:16 手机', w: 50, h: 90 },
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
      <span className="field-label">{label}</span>
      <div className="input-row">
        <input
          className="glass-range"
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <span className="range-value">
          {value}
          {suffix}
        </span>
      </div>
    </div>
  )
}

/** 图片裁剪：支持可视化拖拽选区 + 比例预设 + 百分比精调 */
export function ClipPanel({
  settings,
  onChange,
  previewSrc,
}: PanelProps & { previewSrc?: string | null }) {
  const stageRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
  } | null>(null)

  const leftPct = Math.max(0, Math.min(100 - settings.clipW, settings.clipX))
  const topPct = Math.max(0, Math.min(100 - settings.clipH, settings.clipY))

  const pickRatio = (id: (typeof RATIOS)[number]['id']) => {
    const r = RATIOS.find((x) => x.id === id)
    if (!r) return
    onChange({
      clipRatio: id,
      clipW: r.w,
      clipH: r.h,
      clipX: Math.min(settings.clipX, 100 - r.w),
      clipY: Math.min(settings.clipY, 100 - r.h),
    })
  }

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
    const stage = stageRef.current
    if (!d || !stage) return
    const rect = stage.getBoundingClientRect()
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
    <div className="panel clip-panel">
      {previewSrc && (
        <div className="clip-preview-wrap">
          <span className="field-label">可视化选区预览（可拖拽框选位置）</span>
          <div ref={stageRef} className="clip-preview-stage">
            <img src={previewSrc} alt="裁剪预览" draggable={false} />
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
                {settings.clipW}% × {settings.clipH}%
              </span>
            </div>
          </div>
        </div>
      )}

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
        onChange={(clipW) => onChange({ clipW, clipRatio: 'free' })}
      />
      <Slider
        label="裁剪高度"
        value={settings.clipH}
        min={10}
        max={100}
        suffix="%"
        onChange={(clipH) => onChange({ clipH, clipRatio: 'free' })}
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
          宽高/位置为相对原图的百分比。调整大小后位置超出边界会自动收敛到图片范围内。
        </span>
      </div>
    </div>
  )
}
