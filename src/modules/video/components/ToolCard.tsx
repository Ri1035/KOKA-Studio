import { Link } from 'react-router'
import { Star } from 'lucide-react'
import type { ToolMeta } from '../data/tools'
import { ToolIcon } from './ToolIcon'

interface ToolCardProps {
  tool: ToolMeta
  isFavorite: boolean
  onToggleFavorite: (id: string) => void
}

export default function ToolCard({ tool, isFavorite, onToggleFavorite }: ToolCardProps) {
  const target = tool.id === 'gif-compress' ? '/?mode=gif' : `/video/tool/${tool.id}`
  const displayTags = tool.id === 'gif-compress' ? ['GIF', '高速引擎'] : tool.tags.slice(0, 3)

  return (
    <Link
      to={target}
      className="group card p-5 hover:-translate-y-0.5 transition-all duration-150 cursor-pointer block"
      style={{ textDecoration: 'none' }}
    >
      <div className="flex items-start justify-between mb-3">
        <ToolIcon toolId={tool.id} category={tool.category} size={18} boxSize={38} />
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault()
            onToggleFavorite(tool.id)
          }}
          title={isFavorite ? '取消收藏' : '加入收藏'}
          style={{
            padding: 4,
            borderRadius: 999,
            color: isFavorite ? '#f59e0b' : 'var(--ks-text-tertiary)',
            transition: 'color 0.15s ease, transform 0.15s ease',
          }}
        >
          <Star size={16} fill={isFavorite ? '#f59e0b' : 'none'} />
        </button>
      </div>
      <h3 className="font-semibold text-sm mb-1" style={{ color: 'var(--ks-text)' }}>
        {tool.name}
      </h3>
      <p
        className="text-xs line-clamp-2 mb-3 leading-relaxed"
        style={{ color: 'var(--ks-text-secondary)', minHeight: 34 }}
      >
        {tool.description}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {displayTags.map((tag) => (
          <span
            key={tag}
            className="badge"
            style={{ background: 'var(--ks-bg-subtle)', color: 'var(--ks-text-secondary)' }}
          >
            {tag}
          </span>
        ))}
      </div>
    </Link>
  )
}
