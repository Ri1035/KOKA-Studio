import type { ModeId } from '../core/types'
import { MODE_GROUPS } from './modeMeta'

interface Props {
  mode: ModeId
  onChange: (mode: ModeId) => void
}

export function ModeTabs({ mode, onChange }: Props) {
  return (
    <aside className="photo-sidebar" aria-label="图片工具导航">
      <nav className="photo-sidebar-nav">
        {MODE_GROUPS.map((group) => (
          <div key={group.label} className="sidebar-group">
            <span className="sidebar-group-label">{group.label}</span>
            <div className="sidebar-group-items">
              {group.modes.map((m) => {
                const Icon = m.icon
                const isActive = mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`mode-tab${isActive ? ' active' : ''}`}
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => onChange(m.id)}
                  >
                    <Icon size={15} className="mode-tab-icon" />
                    <span>{m.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}
