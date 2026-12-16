import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowLeft } from 'lucide-react'
import type { ToolMeta } from '../data/tools'
import { useI18n } from '../i18n'
import { ToolIcon } from './ToolIcon'

interface ToolShellProps {
  tool: ToolMeta
  children: ReactNode
  maxWidth?: string
}

export default function ToolShell({ tool, children, maxWidth = 'max-w-2xl' }: ToolShellProps) {
  const { t } = useI18n()
  return (
    <div className={`${maxWidth} mx-auto px-5 py-7 animate-fade-in w-full`}>
      <div className="mb-5">
        <Link
          to="/video"
          className="inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
          style={{ color: 'var(--ks-text-secondary)' }}
        >
          <ArrowLeft size={15} />
          {t('back')}
        </Link>
        <div className="flex items-center gap-3.5 mt-3">
          <ToolIcon toolId={tool.id} category={tool.category} size={20} boxSize={44} />
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--ks-text)', margin: 0 }}>
              {tool.name}
            </h1>
            <p className="text-sm" style={{ color: 'var(--ks-text-secondary)', margin: '2px 0 0' }}>
              {tool.description}
            </p>
          </div>
        </div>
      </div>
      <div className="card p-6">{children}</div>
    </div>
  )
}
