import { Suspense, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Search, X } from 'lucide-react'
import { DEV_TOOLS, TOOL_CATEGORIES, getDevToolById } from '../routes'
import { DevToolIcon } from './DevToolIcon'
import '../tools.css'

const LAST_TOOL_KEY = 'koka_devtools_last_v1'

function loadLastToolId(): string {
  try {
    const saved = localStorage.getItem(LAST_TOOL_KEY)
    if (saved && getDevToolById(saved)) return saved
  } catch {
    /* ignore */
  }
  return DEV_TOOLS[0].id
}

/** 持久化双栏开发工具工作台（作为 /tools 布局路由承载 /tools 与 /tools/:id，切工具不卸载侧栏） */
export function DevToolsWorkbench({ activeId }: { activeId?: string }) {
  const { id: routeId } = useParams<{ id: string }>()
  const [query, setQuery] = useState('')
  const resolvedId = activeId ?? routeId ?? loadLastToolId()
  const tool = getDevToolById(resolvedId)

  useEffect(() => {
    if (!tool) return
    try {
      localStorage.setItem(LAST_TOOL_KEY, tool.id)
    } catch {
      /* ignore */
    }
  }, [tool])

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? DEV_TOOLS.filter(
          (t) =>
            t.name.toLowerCase().includes(q) ||
            t.desc.toLowerCase().includes(q) ||
            t.id.toLowerCase().includes(q) ||
            t.category.toLowerCase().includes(q),
        )
      : DEV_TOOLS
    return TOOL_CATEGORIES.map((cat) => ({
      cat,
      items: list.filter((t) => t.category === cat),
    })).filter((g) => g.items.length > 0)
  }, [query])

  const Component = tool?.component ?? null

  return (
    <div className="tools-scope animate-fade-in">
      <div className="tools-workbench">
        <aside className="tools-sidebar" aria-label="开发工具导航">
          <div className="tools-sidebar-search">
            <Search size={14} className="tools-search-icon" />
            <input
              type="text"
              className="tools-search-input"
              placeholder={`搜索 ${DEV_TOOLS.length} 款工具…`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button
                type="button"
                className="tools-search-clear"
                aria-label="清空搜索"
                onClick={() => setQuery('')}
              >
                <X size={13} />
              </button>
            )}
          </div>

          <nav className="tools-sidebar-nav">
            {grouped.length === 0 ? (
              <p className="tools-sidebar-empty">未匹配到相关工具</p>
            ) : (
              grouped.map((g) => (
                <div key={g.cat} className="tools-nav-group">
                  <span className="tools-nav-group-label">{g.cat}</span>
                  <div className="tools-nav-items">
                    {g.items.map((item) => {
                      const active = tool?.id === item.id
                      return (
                        <Link
                          key={item.id}
                          to={`/tools/${item.id}`}
                          className={`tools-nav-item${active ? ' active' : ''}`}
                          aria-current={active ? 'page' : undefined}
                        >
                          <DevToolIcon name={item.icon} size={15} boxed={false} />
                          <span>{item.name}</span>
                        </Link>
                      )
                    })}
                  </div>
                </div>
              ))
            )}
          </nav>
        </aside>

        <main className="tools-main">
          {tool && Component ? (
            <>
              <header className="tools-main-header">
                <div className="tools-main-title-wrap">
                  <DevToolIcon name={tool.icon} size={18} />
                  <div>
                    <div className="tools-main-title-row">
                      <h1 className="tools-main-title">{tool.name}</h1>
                      <span className="tools-main-cat">{tool.category}</span>
                    </div>
                    <p className="tools-main-desc">{tool.desc}</p>
                  </div>
                </div>
              </header>

              <div className="tools-main-scroll">
                <section className="card tools-detail-card">
                  <Suspense
                    fallback={
                      <div
                        className="py-16 text-center text-sm"
                        style={{ color: 'var(--ks-text-tertiary)' }}
                      >
                        正在加载工具组件…
                      </div>
                    }
                  >
                    <Component key={tool.id} />
                  </Suspense>
                </section>
              </div>
            </>
          ) : (
            <div className="tools-not-found">
              <p>未找到对应工具，请从左侧导航选择</p>
              <Link to={`/tools/${DEV_TOOLS[0].id}`} className="apple-btn apple-btn-primary">
                打开 {DEV_TOOLS[0].name}
              </Link>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
