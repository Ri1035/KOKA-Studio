import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { MoveHorizontal } from 'lucide-react'

interface Props {
  beforeSrc: string
  afterSrc: string
  name: string
  beforeLabel?: string
  afterLabel?: string
  className?: string
}

/** 可鼠标/触控/键盘丝滑拖动的原图与处理后对比组件（使用 clip-path 确保两图层像素级严格对齐） */
export function SplitCompare({
  beforeSrc,
  afterSrc,
  name,
  beforeLabel = '原图',
  afterLabel = '处理后',
  className = '',
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)
  const [pos, setPos] = useState(50)

  const updateFromClientX = (clientX: number) => {
    const el = boxRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return
    const pct = ((clientX - rect.left) / rect.width) * 100
    setPos(Math.max(2, Math.min(98, Math.round(pct * 10) / 10)))
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.currentTarget.focus({ preventScroll: true })
    draggingRef.current = true
    e.currentTarget.setPointerCapture(e.pointerId)
    updateFromClientX(e.clientX)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return
    updateFromClientX(e.clientX)
  }

  const onPointerUp = () => {
    draggingRef.current = false
  }

  return (
    <div
      ref={boxRef}
      className={`split-compare${className ? ` ${className}` : ''}`}
      role="slider"
      tabIndex={0}
      aria-label="左右拖拽对比原图与处理后效果"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pos)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setPos((p) => Math.max(2, p - 4))
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          setPos((p) => Math.min(98, p + 4))
        }
      }}
    >
      <img className="split-compare-img" src={afterSrc} alt={`${name} ${afterLabel}`} draggable={false} />
      <img
        className="split-compare-img split-compare-before"
        src={beforeSrc}
        alt={`${name} ${beforeLabel}`}
        draggable={false}
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      />
      <div className="split-compare-divider" style={{ left: `${pos}%` }}>
        <span className="split-compare-knob" aria-hidden="true">
          <MoveHorizontal size={14} />
        </span>
      </div>
      <span className="split-label left" style={{ opacity: pos < 14 ? 0.25 : 1 }}>
        {beforeLabel}
      </span>
      <span className="split-label right" style={{ opacity: pos > 86 ? 0.25 : 1 }}>
        {afterLabel}
      </span>
    </div>
  )
}
