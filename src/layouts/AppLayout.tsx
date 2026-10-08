import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { CATEGORIES, TOOLS, readyCount, toolsByCategory } from '../routes'
import { APP_VERSION } from '../version'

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

function Sidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-20 flex w-64 flex-col bg-black text-white">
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
      <div className="border-t border-white/20 px-5 py-4 text-xs text-white/50">
        <p className="font-bold text-white/80">TOOLBOX</p>
        <p>{APP_VERSION} · {TOOLS.length} 个工具 · {readyCount} 个已上线</p>
      </div>
    </aside>
  )
}

export default function AppLayout() {
  const location = useLocation()
  return (
    <div className="min-h-screen bg-white text-black">
      <Sidebar />
      <main key={location.pathname} className="ml-64 min-h-screen px-8 py-8 md:px-12">
        <Outlet />
      </main>
    </div>
  )
}
