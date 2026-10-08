import { useCallback, useEffect, useState } from 'react'
import QRCode from 'qrcode'

type ErrorLevel = 'L' | 'M' | 'Q' | 'H'

export default function QrCodeTool() {
  const [text, setText] = useState('https://example.com')
  const [size, setSize] = useState(280)
  const [level, setLevel] = useState<ErrorLevel>('M')
  const [dark, setDark] = useState('#000000')
  const [light, setLight] = useState('#FFFFFF')
  const [dataUrl, setDataUrl] = useState('')
  const [error, setError] = useState('')

  const generate = useCallback(async () => {
    setError('')
    if (!text.trim()) {
      setDataUrl('')
      return
    }
    try {
      const url = await QRCode.toDataURL(text, {
        width: size,
        margin: 2,
        errorCorrectionLevel: level,
        color: { dark, light },
      })
      setDataUrl(url)
    } catch (err) {
      setError(err instanceof Error ? err.message : '二维码生成失败')
    }
  }, [text, size, level, dark, light])

  useEffect(() => {
    void generate()
  }, [generate])

  const download = () => {
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `qrcode_${Date.now()}.png`
    a.click()
  }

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
            className="h-28 w-full resize-y rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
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
              className="w-full accent-blue-600"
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
              className="w-full rounded border-2 border-black p-2 text-sm font-bold outline-none focus:border-blue-600"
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
              className="h-10 w-full cursor-pointer rounded border-2 border-black p-1"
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
              className="h-10 w-full cursor-pointer rounded border-2 border-black p-1"
            />
          </div>
        </div>

        {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
      </div>

      <div>
        <div className="flex min-h-[300px] items-center justify-center rounded border-2 border-black bg-white p-6">
          {dataUrl ? (
            <img src={dataUrl} alt="二维码预览" className="max-h-72 max-w-full" style={{ width: Math.min(size, 288) }} />
          ) : (
            <p className="text-sm text-gray-400">输入内容后自动生成</p>
          )}
        </div>
        <button
          type="button"
          onClick={download}
          disabled={!dataUrl}
          className="mt-3 w-full rounded border-2 border-black bg-black px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-600 disabled:cursor-not-allowed disabled:opacity-40"
        >
          下载 PNG
        </button>
      </div>
    </div>
  )
}
