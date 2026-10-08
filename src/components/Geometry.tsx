/** 几何装饰元素：圆形 / 方形 / 三角形（纯色块，配合 geometric-bold 风格） */

export function Circle({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block rounded-full ${className}`} />
}

export function Square({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`block ${className}`} />
}

export function Triangle({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`block ${className}`}
      style={{
        width: 0,
        height: 0,
        borderLeft: '0.5em solid transparent',
        borderRight: '0.5em solid transparent',
        borderBottom: '0.87em solid currentColor',
      }}
    />
  )
}
