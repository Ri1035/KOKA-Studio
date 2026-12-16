import { useCallback, useEffect, useRef, useState } from 'react'
import { codeToHtml } from 'shiki'
import { toPng } from 'html-to-image'

const LANGUAGES = [
  ['typescript', 'TypeScript'],
  ['javascript', 'JavaScript'],
  ['python', 'Python'],
  ['java', 'Java'],
  ['go', 'Go'],
  ['rust', 'Rust'],
  ['c', 'C'],
  ['cpp', 'C++'],
  ['csharp', 'C#'],
  ['php', 'PHP'],
  ['ruby', 'Ruby'],
  ['swift', 'Swift'],
  ['kotlin', 'Kotlin'],
  ['sql', 'SQL'],
  ['json', 'JSON'],
  ['html', 'HTML'],
  ['css', 'CSS'],
  ['bash', 'Bash'],
  ['xml', 'XML'],
  ['yaml', 'YAML'],
] as const

const THEMES = ['github-dark', 'github-light', 'dracula', 'one-dark-pro', 'nord', 'tokyo-night'] as const

const DEFAULT_CODE = `// 代码高亮示例
function greet(name: string): string {
  return \`你好，\${name}！\`
}

const tools = [25]
tools.forEach((n) => console.log(greet('KOKA Studio')))
`

export default function CodeToImage() {
  const [code, setCode] = useState(DEFAULT_CODE)
  const [lang, setLang] = useState<string>('typescript')
  const [theme, setTheme] = useState<string>('github-dark')
  const [fontSize, setFontSize] = useState(16)
  const [padding, setPadding] = useState(32)
  const [highlighted, setHighlighted] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const renderHighlight = useCallback(async () => {
    try {
      const html = await codeToHtml(code, {
        lang,
        theme: theme as (typeof THEMES)[number],
      })
      setHighlighted(html)
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '高亮失败，请检查语言与代码')
    }
  }, [code, lang, theme])

  useEffect(() => {
    const timer = setTimeout(() => void renderHighlight(), 300)
    return () => clearTimeout(timer)
  }, [renderHighlight])

  const download = async () => {
    if (!cardRef.current || busy) return
    setBusy(true)
    setError('')
    try {
      const dataUrl = await toPng(cardRef.current, { pixelRatio: 2, cacheBust: true })
      const a = document.createElement('a')
      a.href = dataUrl
      a.download = `code_${Date.now()}.png`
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
        <label className="mb-2 block text-sm font-bold" htmlFor="ci-code">
          代码
        </label>
        <textarea
          id="ci-code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          className="h-72 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm leading-relaxed outline-none focus:border-[#0071e3]"
        />
        <div className="mt-3 grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="ci-lang">
              语言
            </label>
            <select
              id="ci-lang"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              className="w-full rounded-xl border border-black/10 p-2 text-sm font-bold outline-none focus:border-[#0071e3]"
            >
              {LANGUAGES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="ci-theme">
              主题
            </label>
            <select
              id="ci-theme"
              value={theme}
              onChange={(e) => setTheme(e.target.value)}
              className="w-full rounded-xl border border-black/10 p-2 text-sm font-bold outline-none focus:border-[#0071e3]"
            >
              {THEMES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="ci-font">
              字号：{fontSize}px
            </label>
            <input
              id="ci-font"
              type="range"
              min={12}
              max={28}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="w-full accent-[#0071e3]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="ci-padding">
              内边距：{padding}px
            </label>
            <input
              id="ci-padding"
              type="range"
              min={16}
              max={80}
              value={padding}
              onChange={(e) => setPadding(Number(e.target.value))}
              className="w-full accent-[#0071e3]"
            />
          </div>
        </div>

        {error && <div className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold">预览（2× 导出）</span>
          <button
            type="button"
            onClick={() => void download()}
            disabled={busy || !highlighted}
            className="rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {busy ? '导出中…' : '下载 PNG'}
          </button>
        </div>
        <div
          ref={cardRef}
          style={{ fontSize, padding }}
          className="overflow-auto rounded-lg"
        >
          {highlighted ? (
            <div
              style={{ fontSize, fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }}
              className="[&_pre]:!bg-transparent [&_pre]:!p-0 [&_pre]:!m-0 [&_pre]:overflow-visible"
              dangerouslySetInnerHTML={{ __html: highlighted }}
            />
          ) : (
            <p className="py-8 text-center text-sm text-gray-500">生成中…</p>
          )}
        </div>
        <p className="mt-2 text-xs text-gray-500">高亮由 shiki 提供（VS Code 同款引擎），导出为 2× 高清 PNG。</p>
      </div>
    </div>
  )
}
