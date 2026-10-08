import type { ReactNode } from 'react'
import { usePageMeta } from '../hooks/usePageMeta'

interface ToolShellProps {
  title: string
  desc: string
  children: ReactNode
}

/** 工具页统一外壳：标题 + 描述 + 功能区 */
export default function ToolShell({ title, desc, children }: ToolShellProps) {
  usePageMeta(title, desc)
  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-8">
        <div className="flex items-start gap-4">
          <span className="mt-2 inline-block h-4 w-4 bg-red-500" />
          <div>
            <h1 className="text-4xl font-black tracking-tight md:text-6xl">{title}</h1>
            <p className="mt-3 max-w-xl text-base text-gray-600">{desc}</p>
          </div>
        </div>
      </header>
      <section className="rounded-xl border-2 border-black bg-white p-6 md:p-8">{children}</section>
    </div>
  )
}
