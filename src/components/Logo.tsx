import { NavLink } from 'react-router-dom'

interface LogoProps {
  /** md：侧边栏尺寸；sm：移动端顶栏尺寸 */
  size?: 'md' | 'sm'
  /** 紧凑模式：去掉内边距（用于顶栏） */
  compact?: boolean
  onClick?: () => void
}

/** 品牌 Logo：吊牌图标（public/favicon.svg）+ 文字 */
export default function Logo({ size = 'md', compact = false, onClick }: LogoProps) {
  const icon = size === 'md' ? 'h-10 w-auto' : 'h-7 w-auto'
  const text = size === 'md' ? 'text-2xl' : 'text-lg'
  return (
    <NavLink
      to="/"
      onClick={onClick}
      className={compact ? 'flex items-center gap-2' : 'flex items-center gap-3 px-5 py-5'}
    >
      <img src="/favicon.svg" alt="TOOLBOX 图标" className={`${icon} shrink-0 bg-white`} />
      <span className={`${text} font-black tracking-tight`}>TOOLBOX</span>
    </NavLink>
  )
}
