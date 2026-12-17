import { useParams } from 'react-router'
import { DevToolsWorkbench } from './components/DevToolsLayout'

export default function ToolDetailPage() {
  const { id } = useParams<{ id: string }>()
  return <DevToolsWorkbench activeId={id} />
}
