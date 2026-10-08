import ToolShell from '../components/ToolShell'
import type { ToolDef } from '../routes'

export default function ToolPage({ tool }: { tool: ToolDef }) {
  const Component = tool.component
  return (
    <ToolShell title={tool.name} desc={tool.desc}>
      <Component />
    </ToolShell>
  )
}
