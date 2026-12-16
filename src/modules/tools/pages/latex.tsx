import { useMemo, useRef, useState } from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { toPng } from 'html-to-image'
import { CopyButton } from '../../../shared/CopyButton'

const PRESETS = [
  ['欧拉公式', String.raw`e^{i\pi} + 1 = 0`],
  ['勾股定理', String.raw`a^2 + b^2 = c^2`],
  ['正态分布', String.raw`f(x) = \frac{1}{\sigma\sqrt{2\pi}} e^{-\frac{(x-\mu)^2}{2\sigma^2}}`],
  ['傅里叶变换', String.raw`\hat{f}(\xi) = \int_{-\infty}^{\infty} f(x) e^{-2\pi i x \xi} \, dx`],
  ['麦克斯韦方程', String.raw`\nabla \cdot \vec{E} = \frac{\rho}{\varepsilon_0}`],
  ['矩阵', String.raw`A = \begin{bmatrix} 1 & 2 \\ 3 & 4 \end{bmatrix}`],
] as const

function renderLatex(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: false,
    output: 'html',
    strict: false,
  })
}

export default function LatexTool() {
  const [input, setInput] = useState(PRESETS[3][1])
  const [displayMode, setDisplayMode] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const outputRef = useRef<HTMLDivElement>(null)

  const rendered = useMemo(() => {
    if (!input.trim()) return { html: '', error: '' }
    try {
      return { html: renderLatex(input, displayMode), error: '' }
    } catch (err) {
      return { html: '', error: err instanceof Error ? err.message : '公式渲染失败' }
    }
  }, [input, displayMode])

  const download = async () => {
    if (!outputRef.current || busy) return
    setBusy(true)
    setError('')
    try {
      const dataUrl = await toPng(outputRef.current, { pixelRatio: 2, cacheBust: true })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `latex_${Date.now()}.png`
      a.click()
    } catch (err) {
      setError(err instanceof Error ? err.message : '图片导出失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <div className="mb-2 flex flex-wrap gap-2">
          {PRESETS.map(([name, tex]) => (
            <button
              key={name}
              type="button"
              onClick={() => setInput(tex)}
              className="rounded-xl border border-black/10 bg-white px-2 py-1 text-xs font-bold transition-colors hover:bg-[#0077ed]/5"
            >
              {name}
            </button>
          ))}
        </div>
        <label className="mb-2 block text-sm font-bold" htmlFor="lt-input">
          LaTeX 公式
        </label>
        <textarea
          id="lt-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          className="h-40 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm leading-relaxed outline-none focus:border-[#0071e3]"
        />
        <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-bold" htmlFor="lt-display">
          <input
            id="lt-display"
            type="checkbox"
            checked={displayMode}
            onChange={(e) => setDisplayMode(e.target.checked)}
            className="h-4 w-4 accent-[#0071e3]"
          />
          块级公式（display mode，居中放大）
        </label>
        <p className="mt-3 text-xs text-gray-500">由 KaTeX 渲染（TeX 排版引擎），可导出 2× 高清 PNG。</p>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold">渲染结果</span>
          <div className="flex gap-2">
            <CopyButton text={input} label="复制公式" />
            <button
              type="button"
              onClick={() => void download()}
              disabled={busy || !rendered.html}
              className="rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {busy ? '导出中…' : '下载 PNG'}
            </button>
          </div>
        </div>
        <div
          ref={outputRef}
          className={`flex min-h-40 items-center justify-center overflow-auto rounded-xl border border-black/10 bg-white p-6 ${displayMode ? 'text-3xl' : 'text-2xl'}`}
        >
          {rendered.html ? (
            <div
              dangerouslySetInnerHTML={{ __html: rendered.html }}
              style={{ color: '#111' }}
              className="[&_.katex]:text-current"
            />
          ) : (
            <p className="text-sm text-gray-400">输入公式后自动渲染</p>
          )}
        </div>
        {(rendered.error || error) && (
          <div className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">
            {rendered.error || error}
          </div>
        )}
      </div>
    </div>
  )
}
