import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

type ErrorLevel = 'L' | 'M' | 'Q' | 'H'

export default function QrCodeTool() {
  const [text, setText] = useState('https://photo-toolkit.pages.dev')
  const [size, setSize] = useState(280)
  const [level, setLevel] = useState<ErrorLevel>('M')
  const [dark, setDark] = useState('#000000')
  const [light, setLight] = useState('#FFFFFF')
  const [dataUrl, setDataUrl] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const trimmed = text.trim()
    if (!trimmed) return
    let cancelled = false
    void QRCode.toDataURL(text, {
      width: size,
      margin: 2,
      errorCorrectionLevel: level,
      color: { dark, light },
    }).then(
      (url) => {
        if (!cancelled) {
          setDataUrl(url)
          setError('')
        }
      },
      (err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : '二维码生成失败')
        }
      },
    )
    return () => {
      cancelled = true
    }
  }, [text, size, level, dark, light])

  const hasText = Boolean(text.trim())
  const activeUrl = hasText ? dataUrl : ''
  const activeError = hasText ? error : ''

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="qr-text">
            内容
          </label>
          <textarea
            id="qr-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder="输入文本或网址…"
            className="h-28 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm outline-none focus:border-[#0071e3]"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-size">
              尺寸：{size}px
            </label>
            <input
              id="qr-size"
              type="range"
              min={128}
              max={1024}
              step={8}
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-full accent-[#0071e3]"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-level">
              纠错级别
            </label>
            <select
              id="qr-level"
              value={level}
              onChange={(e) => setLevel(e.target.value as ErrorLevel)}
              className="w-full rounded-xl border border-black/10 p-2 text-sm font-bold outline-none focus:border-[#0071e3]"
            >
              <option value="L">L（约 7% 恢复）</option>
              <option value="M">M（约 15% 恢复）</option>
              <option value="Q">Q（约 25% 恢复）</option>
              <option value="H">H（约 30% 恢复）</option>
            </select>
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-dark">
              前景色
            </label>
            <input
              id="qr-dark"
              type="color"
              value={dark}
              onChange={(e) => setDark(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-black/10 p-1"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="qr-light">
              背景色
            </label>
            <input
              id="qr-light"
              type="color"
              value={light}
              onChange={(e) => setLight(e.target.value)}
              className="h-10 w-full cursor-pointer rounded-xl border border-black/10 p-1"
            />
          </div>
        </div>

        {activeError && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{activeError}</div>}
      </div>

      <div>
        <div className="flex min-h-[300px] items-center justify-center rounded-xl border border-black/10 bg-white p-6">
          {activeUrl ? (
            <img src={activeUrl} alt="二维码预览" className="max-h-72 max-w-full" style={{ width: Math.min(size, 288) }} />
          ) : (
            <p className="text-sm text-gray-400">输入内容后自动生成</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => {
            if (!activeUrl) return
            const a = document.createElement('a')
            a.href = activeUrl
            a.download = `qrcode_${Date.now()}.png`
            a.click()
          }}
          disabled={!activeUrl}
          className="mt-3 w-full rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed] disabled:cursor-not-allowed disabled:opacity-40"
        >
          下载 PNG
        </button>
      </div>
    </div>
  )
}
