import { useMemo, useState } from 'react'
import { AlertCircle, AudioLines, Film, History, LayoutGrid, RefreshCw, Search, Star } from 'lucide-react'
import { TOOLS, CATEGORY_LABELS, TOTAL_TOOLS, type ToolCategory } from './data/tools'
import { useI18n } from './i18n'
import { useFavorites } from './hooks/useFavorites'
import ToolCard from './components/ToolCard'
import HistoryPanel from './components/HistoryPanel'
import ErrorLogPanel from './components/ErrorLogPanel'

type FilterTab = 'all' | 'favorites' | ToolCategory

const CATEGORY_ICON: Record<ToolCategory, typeof Film> = {
  convert: RefreshCw,
  video: Film,
  audio: AudioLines,
}

export default function VideoHomePage() {
  const { t } = useI18n()
  const { favorites, toggleFavorite, isFavorite } = useFavorites()
  const [activeTab, setActiveTab] = useState<FilterTab>('convert')
  const [search, setSearch] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [showErrors, setShowErrors] = useState(false)

  const tabs: { key: FilterTab; label: string; icon: typeof Film }[] = [
    ...(['convert', 'video', 'audio'] as ToolCategory[]).map((c) => ({
      key: c as FilterTab,
      label: CATEGORY_LABELS[c].zh,
      icon: CATEGORY_ICON[c],
    })),
    {
      key: 'favorites',
      label: `${t('favorites')}${favorites.length > 0 ? ` (${favorites.length})` : ''}`,
      icon: Star,
    },
    { key: 'all', label: t('allTools'), icon: LayoutGrid },
  ]

  const filteredTools = useMemo(() => {
    let tools = TOOLS
    if (activeTab === 'favorites') {
      tools = tools.filter((tool) => favorites.includes(tool.id))
    } else if (activeTab !== 'all') {
      tools = tools.filter((tool) => tool.category === activeTab)
    }
    if (search.trim()) {
      const q = search.toLowerCase()
      tools = tools.filter(
        (tool) =>
          tool.name.toLowerCase().includes(q) ||
          tool.nameEn.toLowerCase().includes(q) ||
          tool.description.toLowerCase().includes(q) ||
          tool.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
    }
    return tools
  }, [activeTab, search, favorites])

  const categoryOrder: ToolCategory[] = ['convert', 'video', 'audio']

  return (
    <div className="w-full max-w-6xl mx-auto px-5 py-7 animate-fade-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <h1
            className="text-2xl font-bold tracking-tight"
            style={{ color: 'var(--ks-text)', margin: 0 }}
          >
            {t('appName')}
            <span
              className="ml-2.5 text-xs font-semibold px-2.5 py-0.5 rounded-full align-middle"
              style={{ background: 'var(--ks-bg-muted)', color: 'var(--ks-text-secondary)' }}
            >
              {TOTAL_TOOLS} {t('toolsCount')}
            </span>
          </h1>
          <p className="text-sm mt-1" style={{ color: 'var(--ks-text-secondary)', marginBottom: 0 }}>
            {t('tagline')}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            onClick={() => setShowHistory(true)}
          >
            <History size={14} /> 处理历史
          </button>
          <button
            type="button"
            className="apple-btn apple-btn-secondary apple-btn-sm"
            onClick={() => setShowErrors(true)}
          >
            <AlertCircle size={14} /> 错误日志
          </button>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-7">
        <div className="flex flex-wrap gap-1.5 p-1 rounded-full" style={{ background: 'var(--ks-bg-muted)' }}>
          {tabs.map((tab) => {
            const Icon = tab.icon
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-all"
                style={{
                  background: active ? 'var(--ks-bg-elevated)' : 'transparent',
                  color: active ? 'var(--ks-text)' : 'var(--ks-text-secondary)',
                  fontWeight: active ? 600 : 500,
                  boxShadow: active ? '0 1px 3px rgba(0,0,0,0.08)' : 'none',
                }}
              >
                <Icon size={13} />
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search
            size={15}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--ks-text-tertiary)',
              pointerEvents: 'none',
            }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('search')}
            className="apple-input"
            style={{ paddingLeft: 36, borderRadius: 999 }}
          />
        </div>
      </div>

      {/* Tools Grid */}
      {activeTab === 'all' && !search ? (
        <div className="space-y-9">
          {categoryOrder.map((cat) => {
            const catTools = filteredTools.filter((tool) => tool.category === cat)
            if (catTools.length === 0) return null
            const Icon = CATEGORY_ICON[cat]
            return (
              <section key={cat}>
                <div className="flex items-center gap-2 mb-3.5">
                  <Icon size={17} style={{ color: 'var(--ks-accent)' }} />
                  <h2 className="text-base font-bold" style={{ margin: 0, color: 'var(--ks-text)' }}>
                    {CATEGORY_LABELS[cat].zh}
                  </h2>
                  <span className="text-xs" style={{ color: 'var(--ks-text-tertiary)' }}>
                    ({catTools.length})
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                  {catTools.map((tool) => (
                    <ToolCard
                      key={tool.id}
                      tool={tool}
                      isFavorite={isFavorite(tool.id)}
                      onToggleFavorite={toggleFavorite}
                    />
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <>
          {filteredTools.length === 0 ? (
            <div className="card text-center py-16" style={{ color: 'var(--ks-text-tertiary)' }}>
              <p className="text-sm" style={{ margin: 0 }}>
                {activeTab === 'favorites' ? '还没有收藏常用工具，点击卡片右上角星标即可收藏' : '没有找到匹配的工具'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredTools.map((tool) => (
                <ToolCard
                  key={tool.id}
                  tool={tool}
                  isFavorite={isFavorite(tool.id)}
                  onToggleFavorite={toggleFavorite}
                />
              ))}
            </div>
          )}
        </>
      )}

      {showHistory && <HistoryPanel onClose={() => setShowHistory(false)} />}
      {showErrors && <ErrorLogPanel onClose={() => setShowErrors(false)} />}
    </div>
  )
}
