import { Suspense } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import { DevToolIcon } from './ToolsHomePage'
import { getDevToolById } from './routes'
import './tools.css'

export default function ToolDetailPage() {
  const { id } = useParams<{ id: string }>()
  const tool = getDevToolById(id || '')

  if (!tool) {
    return (
      <div className="tools-scope text-center py-16">
        <p style={{ color: 'var(--ks-text-secondary)' }}>未找到对应工具</p>
        <Link to="/tools" className="apple-btn apple-btn-primary mt-4">
          返回开发工具
        </Link>
      </div>
    )
  }

  const Component = tool.component

  return (
    <div className="tools-scope animate-fade-in">
      <div className="tools-detail-head">
        <Link to="/tools" className="tools-back-link">
          <ArrowLeft size={15} />
          <span>全部开发工具</span>
        </Link>
        <div className="tools-detail-title-row">
          <DevToolIcon name={tool.icon} size={20} />
          <div>
            <h1 className="tools-detail-title">{tool.name}</h1>
            <p className="tools-detail-desc">{tool.desc}</p>
          </div>
        </div>
      </div>

      <section className="card tools-detail-card">
        <Suspense
          fallback={
            <div className="py-12 text-center text-sm" style={{ color: 'var(--ks-text-tertiary)' }}>
              正在加载工具组件…
            </div>
          }
        >
          <Component />
        </Suspense>
      </section>
    </div>
  )
}
