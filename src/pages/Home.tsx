import { Link } from 'react-router-dom'
import { Circle, Square, Triangle } from '../components/Geometry'
import { CATEGORIES, TOOLS, readyCount, toolsByCategory } from '../routes'
import { APP_VERSION } from '../version'
import { usePageMeta } from '../hooks/usePageMeta'

function ToolCard({ name, desc, path, status }: (typeof TOOLS)[number]) {
  return (
    <Link
      to={path}
      className="group relative block border-2 border-black bg-white p-5 transition-colors hover:bg-red-500 hover:text-white dark:bg-[#161617] dark:hover:bg-red-500"
    >
      <span className="absolute right-4 top-4 h-3 w-3 bg-blue-600 transition-colors group-hover:bg-white" />
      <p className="text-lg font-black">{name}</p>
      <p className="mt-1 text-sm text-gray-500 transition-colors group-hover:text-white/80">{desc}</p>
      <p className="mt-3 text-xs font-bold uppercase tracking-widest text-gray-400 transition-colors group-hover:text-white/70">
        {status === 'ready' ? '已上线' : '待上线'}
      </p>
    </Link>
  )
}

export default function Home() {
  usePageMeta(
    '开发者在线工具集',
    'TOOLBOX 提供 25 款免费在线开发工具：JSON 解析、进制转换、Base64、MD5/SHA、颜色转换、二维码、图片处理、Markdown、Mermaid、LaTeX 等，数据全程本地处理。',
  )
  return (
    <div>
      {/* Hero */}
      <section className="relative mb-12 overflow-hidden bg-black text-white">
        <Circle className="absolute -right-16 -top-16 h-64 w-64 bg-blue-600" />
        <Square className="absolute bottom-8 right-40 h-20 w-20 bg-red-500" />
        <Triangle className="absolute left-1/3 top-10 text-blue-600" />
        <div className="relative px-6 py-12 sm:px-8 sm:py-16 md:px-12 md:py-24">
          <p className="mb-4 inline-block bg-red-500 px-3 py-1 text-sm font-black tracking-widest">
            {TOOLS.length} TOOLS · {CATEGORIES.length} CATEGORIES
          </p>
          <h1 className="max-w-3xl text-5xl font-black leading-none tracking-tight sm:text-6xl md:text-8xl">
            DEV
            <br />
            TOOLBOX
          </h1>
          <p className="mt-6 max-w-xl text-base text-white/70 sm:text-lg">
            面向开发者的在线工具集：JSON、编码、哈希、颜色、图像、文档与更多。纯浏览器本地运行，免费使用。
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <span className="inline-block bg-white px-4 py-2 text-sm font-black text-black">
              {readyCount} 个已上线
            </span>
            <span className="inline-block bg-blue-600 px-4 py-2 text-sm font-black text-white">
              全部免费
            </span>
          </div>
        </div>
      </section>

      {/* 工具网格 */}
      {CATEGORIES.map((category) => {
        const items = toolsByCategory(category)
        if (items.length === 0) return null
        return (
          <section key={category} className="mb-10">
            <div className="mb-4 flex items-center gap-3">
              <Square className="h-4 w-4 bg-red-500" />
              <h2 className="text-2xl font-black tracking-tight md:text-3xl">{category}</h2>
              <span className="text-sm font-bold text-gray-400">({items.length})</span>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((tool) => (
                <ToolCard key={tool.id} {...tool} />
              ))}
            </div>
          </section>
        )
      })}

      <footer className="mt-16 border-t-2 border-black pt-6 text-sm text-gray-500">
        <p>
          TOOLBOX {APP_VERSION} · 全部工具在浏览器本地运行，不上传任何数据 · 源码见 GitHub
        </p>
      </footer>
    </div>
  )
}