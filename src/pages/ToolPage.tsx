import { Suspense } from 'react'
import ToolShell from '../components/ToolShell'
import type { ToolDef } from '../routes'

export default function ToolPage({ tool }: { tool: ToolDef }) {
  const Component = tool.component
  return (
    <ToolShell title={tool.name} desc={tool.desc}>
      <Suspense fallback={<div className="py-10 text-center text-sm font-bold text-gray-400">加载中…</div>}>
        <Component />
      </Suspense>
    </ToolShell>
  )
}
