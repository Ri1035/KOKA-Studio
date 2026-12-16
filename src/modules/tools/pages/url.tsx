import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

type Mode = 'encode' | 'decode' | 'parse'

/** URL 编码（component 级） */
function urlEncode(text: string): string {
  return encodeURIComponent(text)
}

function urlDecode(text: string): string {
  return decodeURIComponent(text.replace(/\+/g, ' '))
}

interface ParsedUrl {
  href: string
  protocol: string
  host: string
  hostname: string
  port: string
  pathname: string
  search: string
  hash: string
  origin: string
  username: string
  password: string
  params: [string, string][]
}

function parseUrl(input: string): ParsedUrl | null {
  try {
    const u = new URL(input)
    return {
      href: u.href,
      protocol: u.protocol,
      host: u.host,
      hostname: u.hostname,
      port: u.port || '（默认）',
      pathname: u.pathname,
      search: u.search,
      hash: u.hash,
      origin: u.origin,
      username: u.username,
      password: u.password ? '******' : '',
      params: Array.from(u.searchParams.entries()),
    }
  } catch {
    return null
  }
}

export default function UrlTool() {
  const [mode, setMode] = useState<Mode>('encode')
  const [input, setInput] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const parsed = useMemo(() => (mode === 'parse' && input ? parseUrl(input) : null), [mode, input])

  const handleConvert = () => {
    setError('')
    if (!input) {
      setResult('')
      return
    }
    try {
      setResult(mode === 'encode' ? urlEncode(input) : urlDecode(input))
    } catch (err) {
      setResult('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['encode', 'URL 编码'],
            ['decode', 'URL 解码'],
            ['parse', 'URL 解析'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m)
              setResult('')
              setError('')
            }}
            className={[
              'rounded-xl border border-black/10 px-4 py-2 text-sm font-bold transition-colors',
              mode === m ? 'bg-[#0071e3] text-white' : 'bg-white hover:bg-[#0077ed]/5',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="url-input">
          {mode === 'parse' ? '输入完整 URL' : '输入内容'}
        </label>
        <textarea
          id="url-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          placeholder={
            mode === 'parse'
              ? '例如：https://user:pass@example.com:8080/path?q=hello world#section'
              : mode === 'encode'
                ? '例如：https://example.com/?q=你好 世界'
                : '例如：https%3A%2F%2Fexample.com%2F%3Fq%3D%E4%BD%A0%E5%A5%BD'
          }
          className="h-28 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm outline-none focus:border-[#0071e3]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {mode !== 'parse' ? (
          <>
            <button
              type="button"
              onClick={handleConvert}
              className="rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed]"
            >
              转换
            </button>
            <span className="ml-auto text-xs font-bold text-gray-400">
              {result ? `${new Blob([result]).size} 字符` : '等待转换'}
            </span>
          </>
        ) : (
          <span className="text-xs font-bold text-gray-400">输入后自动解析</span>
        )}
      </div>

      {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

      {mode !== 'parse' && result && (
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">结果</span>
            <CopyButton text={result} />
          </div>
          <pre className="max-h-48 overflow-auto rounded-xl border border-black/10 bg-black p-3 font-mono text-sm break-all leading-relaxed text-white">
            {result}
          </pre>
        </div>
      )}

      {mode === 'parse' && parsed && (
        <div className="space-y-2">
          {(
            [
              ['完整地址', parsed.href],
              ['协议', parsed.protocol],
              ['主机', parsed.host],
              ['域名', parsed.hostname],
              ['端口', parsed.port],
              ['路径', parsed.pathname],
              ['查询字符串', parsed.search || '（无）'],
              ['锚点', parsed.hash || '（无）'],
              ['用户名', parsed.username || '（无）'],
            ] as [string, string][]
          ).map(([label, value]) => (
            <div key={label} className="flex items-center justify-between gap-4 rounded-xl border border-black/10 px-4 py-2">
              <span className="w-24 shrink-0 text-sm font-bold text-gray-500">{label}</span>
              <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                <code className="truncate font-mono text-sm">{value}</code>
                <CopyButton text={value} label="" className="px-2 py-1 text-xs" />
              </span>
            </div>
          ))}
          {parsed.params.length > 0 && (
            <div className="rounded-xl border border-black/10 px-4 py-2">
              <div className="mb-2 text-sm font-bold text-gray-500">查询参数（{parsed.params.length}）</div>
              {parsed.params.map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-2 py-1">
                  <span className="font-mono text-sm font-bold">{k}</span>
                  <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                    <code className="truncate font-mono text-sm">{v}</code>
                    <CopyButton text={v} label="" className="px-2 py-1 text-xs" />
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {mode === 'parse' && input !== '' && !parsed && (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">
          无法解析：请输入完整 URL（需包含协议，如 https://）
        </div>
      )}
    </div>
  )
}
