import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { Eraser, Film, Image as ImageIcon, Info, LayoutGrid, ShieldCheck, Wrench } from 'lucide-react'
import { APP_NAME, APP_VERSION } from '../version'
import { AboutModal } from './AboutModal'

type NavTab = 'photo' | 'eraser' | 'collage' | 'video' | 'tools'

function getActiveTab(pathname: string): NavTab {
  if (pathname.startsWith('/eraser')) return 'eraser'
  if (pathname.startsWith('/collage')) return 'collage'
  if (pathname.startsWith('/video')) return 'video'
  if (pathname.startsWith('/tools')) return 'tools'
  return 'photo'
}

export function Shell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const active = getActiveTab(pathname)
  const [aboutOpen, setAboutOpen] = useState(false)

  const navItems: { id: NavTab; to: string; label: string; icon: typeof ImageIcon }[] = [
    { id: 'photo', to: '/', label: '图片工坊', icon: ImageIcon },
    { id: 'eraser', to: '/eraser', label: '框选消除', icon: Eraser },
    { id: 'collage', to: '/collage', label: '拼图工坊', icon: LayoutGrid },
    { id: 'video', to: '/video', label: '音视频工坊', icon: Film },
    { id: 'tools', to: '/tools', label: '开发工具', icon: Wrench },
  ]

  return (
    <div className="ks-shell">
      <header className="ks-header">
        <div className="ks-header-inner">
          <Link to="/" className="ks-brand" aria-label={APP_NAME}>
            <img src="/logo.svg" alt="" className="ks-brand-logo" />
            <span className="ks-brand-name">{APP_NAME}</span>
            <span className="ks-version-pill">{APP_VERSION}</span>
          </Link>

          <nav className="ks-segmented" aria-label="功能分页">
            {navItems.map((item) => {
              const Icon = item.icon
              return (
                <Link
                  key={item.id}
                  to={item.to}
                  className={`ks-seg-item${active === item.id ? ' is-active' : ''}`}
                  aria-current={active === item.id ? 'page' : undefined}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="ks-header-right">
            <span className="ks-privacy-chip">
              <ShieldCheck size={14} />
              纯本地处理 · 不上传
            </span>
            <button
              type="button"
              className="ks-icon-pill"
              onClick={() => setAboutOpen(true)}
              title="关于 KOKA Studio"
            >
              <Info size={14} />
              <span>关于</span>
            </button>
          </div>
        </div>
      </header>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
        {children}
      </div>

      {aboutOpen && <AboutModal onClose={() => setAboutOpen(false)} />}
    </div>
  )
}
