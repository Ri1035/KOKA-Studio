import { useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { CATEGORIES, TOOLS, readyCount, toolsByCategory } from '../routes'
import { APP_VERSION } from '../version'

const THEME_KEY = 'toolbox-theme'

function useTheme() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    document.documentElement.classList.contains('dark') ? 'dark' : 'light',
  )
  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem(THEME_KEY, next)
    } catch {
      /* 隐私模式下忽略 */
    }
    setTheme(next)
  }
  return { theme, toggle }
}

function ThemeToggle({ theme, onToggle }: { theme: 'light' | 'dark'; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={theme === 'dark' ? '切换到亮色模式' : '切换到暗色模式'}
      title={theme === 'dark' ? '亮色模式' : '暗色模式'}
      className="flex h-9 items-center gap-2 rounded border border-white/25 px-3 text-xs font-bold text-white/80 transition-colors hover:border-white/60 hover:text-white"
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4m11.4-11.4 1.4-1.4" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z" />
        </svg>
      )}
      {theme === 'dark' ? 'LIGHT' : 'DARK'}
    </button>
  )
}

function Logo() {
  return (
    <NavLink to="/" className="flex items-center gap-3 px-5 py-5">
      <span className="relative block h-10 w-10">
        <span className="absolute left-0 top-0 h-10 w-10 bg-blue-600" />
        <span className="absolute left-2 top-2 h-6 w-6 bg-red-500" />
        <span className="absolute left-3 top-3 h-2 w-2 bg-white" />
      </span>
      <span className="text-2xl font-black tracking-tight">TOOLBOX</span>
    </NavLink>
  )
}

interface SidebarProps {
  theme: 'light' | 'dark'
  onToggleTheme: () => void
  onNavigate?: () => void
}

function Sidebar({ theme, onToggleTheme, onNavigate }: SidebarProps) {
  return (
    <aside className="flex h-full w-64 flex-col bg-black text-white">
      <Logo />
      <div className="h-px bg-white/20" />
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {CATEGORIES.map((category) => {
          const items = toolsByCategory(category)
          if (items.length === 0) return null
          return (
            <div key={category} className="mb-5">
              <h3 className="px-2 pb-2 text-xs font-bold tracking-widest text-white/50">
                {category}
              </h3>
              <ul className="space-y-1">
                {items.map((tool) => (
                  <li key={tool.id}>
                    <NavLink
                      to={tool.path}
                      onClick={onNavigate}
                      className={({ isActive }) =>
                        [
                          'flex items-center justify-between rounded px-2 py-1.5 text-sm font-medium transition-colors',
                          isActive ? 'bg-red-500 text-white' : 'text-white/80 hover:bg-white/10 hover:text-white',
                        ].join(' ')
                      }
                    >
                      <span>{tool.name}</span>
                      {tool.status === 'planned' && (
                        <span className="rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white/60">
                          待上线
                        </span>
                      )}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </nav>
      <div className="border-t border-white/20 px-5 py-4">
        <p className="text-xs text-white/50">
          <span className="font-bold text-white/80">TOOLBOX</span> · {APP_VERSION} · {TOOLS.length} 个工具 ·{' '}
          {readyCount} 个已上线
        </p>
        <div className="mt-3">
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
    </aside>
  )
}

export default function AppLayout() {
  const location = useLocation()
  const { theme, toggle } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-white text-black">
      {/* 移动端顶部栏 */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b-2 border-black bg-white px-4 py-3 md:hidden">
        <NavLink to="/" onClick={() => setMenuOpen(false)} className="flex items-center gap-2">
          <span className="relative block h-7 w-7">
            <span className="absolute left-0 top-0 h-7 w-7 bg-blue-600" />
            <span className="absolute left-1.5 top-1.5 h-4 w-4 bg-red-500" />
            <span className="absolute left-2 top-2 h-1.5 w-1.5 bg-white" />
          </span>
          <span className="text-lg font-black tracking-tight">TOOLBOX</span>
        </NavLink>
        <div className="flex items-center gap-2">
          <ThemeToggle theme={theme} onToggle={toggle} />
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            aria-label={menuOpen ? '关闭菜单' : '打开菜单'}
            aria-expanded={menuOpen}
            className="flex h-9 w-9 items-center justify-center border-2 border-black bg-white"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5">
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M3 6h18M3 12h18M3 18h18" />
              )}
            </svg>
          </button>
        </div>
      </header>

      {/* 移动端遮罩 */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/60 md:hidden"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* 侧边栏：移动端抽屉，桌面端固定 */}
      <div
        className={`fixed inset-y-0 left-0 z-40 w-64 transform transition-transform duration-200 md:translate-x-0 ${
          menuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <Sidebar theme={theme} onToggleTheme={toggle} onNavigate={() => setMenuOpen(false)} />
      </div>

      <main
        key={location.pathname}
        className="min-h-screen px-5 py-8 md:ml-64 md:px-12"
      >
        <Outlet />
      </main>
    </div>
  )
}
