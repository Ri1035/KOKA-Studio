import type { ReactNode } from 'react'
import type { ToolMeta } from '../data/tools'

interface ToolShellProps {
  tool: ToolMeta
  children: ReactNode
  maxWidth?: string
}

export default function ToolShell({ children, maxWidth = 'max-w-3xl' }: ToolShellProps) {
  return (
    <div className={`${maxWidth} mx-auto animate-fade-in w-full`}>
      <div className="card video-tool-card">{children}</div>
    </div>
  )
}
