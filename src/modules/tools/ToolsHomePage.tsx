import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import {
  Barcode,
  Binary,
  Braces,
  ChevronRight,
  Clock,
  Code2,
  FileCode2,
  FileText,
  Fingerprint,
  GitBranch,
  Hash,
  KeyRound,
  Link2,
  MapPin,
  Palette,
  Pipette,
  QrCode,
  Search,
  Shield,
  Sigma,
  TerminalSquare,
  Timer,
  Wrench,
} from 'lucide-react'
import { DEV_TOOLS, TOOL_CATEGORIES, type DevToolCategory } from './routes'
import './tools.css'

const ICON_MAP: Record<string, typeof Braces> = {
  Braces,
  Binary,
  FileCode2,
  Hash,
  Shield,
  Link2,
  KeyRound,
  Fingerprint,
  Clock,
  Code2,
  QrCode,
  Barcode,
  Pipette,
  Palette,
  FileText,
  GitBranch,
  Sigma,
  TerminalSquare,
  Timer,
  MapPin,
}

export function DevToolIcon({ name, size = 18 }: { name: string; size?: number }) {
  const Icon = ICON_MAP[name] ?? Wrench
  return (
    <span className="tools-icon-box" aria-hidden="true">
      <Icon size={size} />
    </span>
  )
}

export default function ToolsHomePage() {
  const [query, setQuery] = useState('')
  const [activeCat, setActiveCat] = useState<DevToolCategory | 'all'>('all')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DEV_TOOLS.filter((tool) => {
      if (activeCat !== 'all' && tool.category !== activeCat) return false
      if (!q) return true
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.desc.toLowerCase().includes(q) ||
        tool.id.toLowerCase().includes(q)
      )
    })
  }, [query, activeCat])

  const grouped = useMemo(() => {
    return TOOL_CATEGORIES.map((cat) => ({
      cat,
      items: filtered.filter((t) => t.category === cat),
    })).filter((g) => g.items.length > 0)
  }, [filtered])

  return (
    <div className="tools-scope animate-fade-in">
      <div className="tools-hero">
        <div>
          <h1 className="tools-hero-title">开发工具</h1>
          <p className="tools-hero-sub">
            20 款开发者高频实用工具：JSON 与编码哈希 · 二维码条码 · 颜色转换 · Markdown / Mermaid / LaTeX · 全程本地运行
          </p>
        </div>
        <div className="tools-search-wrap">
          <Search size={15} className="tools-search-icon" />
          <input
            type="search"
            className="apple-input tools-search-input"
            placeholder="搜索工具名称或功能…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="tools-cat-bar" role="tablist" aria-label="开发工具分类">
        <button
          type="button"
          className={`apple-chip${activeCat === 'all' ? ' is-active' : ''}`}
          onClick={() => setActiveCat('all')}
        >
          全部（{DEV_TOOLS.length}）
        </button>
        {TOOL_CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            className={`apple-chip${activeCat === cat ? ' is-active' : ''}`}
            onClick={() => setActiveCat(cat)}
          >
            {cat}
          </button>
        ))}
      </div>

      {grouped.length === 0 ? (
        <div className="card p-10 text-center" style={{ color: 'var(--ks-text-secondary)' }}>
          未找到匹配「{query}」的工具
        </div>
      ) : (
        <div className="tools-sections">
          {grouped.map((g) => (
            <section key={g.cat}>
              <div className="tools-sec-head">
                <h2>{g.cat}</h2>
                <span>{g.items.length} 项</span>
              </div>
              <div className="tools-grid">
                {g.items.map((tool) => (
                  <Link key={tool.id} to={`/tools/${tool.id}`} className="tools-card">
                    <DevToolIcon name={tool.icon} size={18} />
                    <div className="tools-card-body">
                      <div className="tools-card-title">{tool.name}</div>
                      <div className="tools-card-desc">{tool.desc}</div>
                    </div>
                    <ChevronRight size={16} className="tools-card-arrow" />
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
