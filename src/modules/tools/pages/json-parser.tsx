import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

type Output = { text: string; error?: string }

/** 解析 JSON 并给出可读的错误定位 */
function parseJson(input: string): Output {
  const trimmed = input.trim()
  if (!trimmed) return { text: '' }
  try {
    const parsed = JSON.parse(trimmed)
    return { text: JSON.stringify(parsed, null, 2) }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    const match = /position (\d+)/.exec(message)
    if (match) {
      const pos = Number(match[1])
      const before = trimmed.slice(0, pos)
      const line = before.split('\n').length
      const column = pos - before.lastIndexOf('\n')
      return { text: '', error: `${message}（第 ${line} 行，第 ${column} 列）` }
    }
    return { text: '', error: message }
  }
}

export default function JsonParser() {
  const [input, setInput] = useState('')
  const [output, setOutput] = useState<Output>({ text: '' })

  const stats = useMemo(() => {
    if (!output.text) return null
    return {
      bytes: new Blob([output.text]).size,
      lines: output.text.split('\n').length,
    }
  }, [output.text])

  const handleFormat = () => setOutput(parseJson(input))
  const handleMinify = () => {
    const trimmed = input.trim()
    if (!trimmed) {
      setOutput({ text: '' })
      return
    }
    try {
      setOutput({ text: JSON.stringify(JSON.parse(trimmed)) })
    } catch (err) {
      setOutput({ text: '', error: err instanceof Error ? err.message : String(err) })
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="json-input">
          输入 JSON
        </label>
        <textarea
          id="json-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          placeholder='粘贴 JSON 内容，例如：{"name": "KOKA Studio", "modules": 5}'
          className="h-40 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm outline-none focus:border-[#0071e3]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleFormat}
          className="rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed]"
        >
          格式化
        </button>
        <button
          type="button"
          onClick={handleMinify}
          className="rounded-xl border border-black/10 bg-white px-4 py-2 text-sm font-bold transition-colors hover:bg-[#0077ed]/5"
        >
          压缩
        </button>
        <span className="ml-auto text-xs font-bold text-gray-400">
          {stats ? `${stats.bytes} 字节 · ${stats.lines} 行` : '等待输入'}
        </span>
      </div>

      {output.error ? (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">
          {output.error}
        </div>
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <label className="text-sm font-bold" htmlFor="json-output">
              输出
            </label>
            {output.text && <CopyButton text={output.text} />}
          </div>
          <pre
            id="json-output"
            className="max-h-96 overflow-auto rounded-xl border border-black/10 bg-black p-3 font-mono text-xs leading-relaxed text-white"
          >
            {output.text || '格式化结果将显示在这里'}
          </pre>
        </div>
      )}
    </div>
  )
}
