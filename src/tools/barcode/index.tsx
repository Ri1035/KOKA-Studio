import { useCallback, useEffect, useState } from 'react'
import JsBarcode from 'jsbarcode'

const FORMATS = [
  ['CODE128', 'CODE128'],
  ['EAN13', 'EAN-13'],
  ['EAN8', 'EAN-8'],
  ['UPC', 'UPC-A'],
  ['ITF14', 'ITF-14'],
  ['CODE39', 'CODE39'],
  ['CODE93', 'CODE93'],
  ['Codabar', 'Codabar'],
] as const

export default function BarcodeTool() {
  const [text, setText] = useState('6901234567892')
  const [format, setFormat] = useState<string>('CODE128')
  const [width, setWidth] = useState(2)
  const [height, setHeight] = useState(80)
  const [dataUrl, setDataUrl] = useState('')
  const [error, setError] = useState('')

  const generate = useCallback(() => {
    setError('')
    if (!text.trim()) {
      setDataUrl('')
      return
    }
    try {
      const canvas = document.createElement('canvas')
      JsBarcode(canvas, text, {
        format,
        width,
        height,
        displayValue: true,
        fontSize: 16,
        margin: 10,
        background: '#ffffff',
        lineColor: '#000000',
      })
      setDataUrl(canvas.toDataURL('image/png'))
    } catch (err) {
      setDataUrl('')
      setError(err instanceof Error ? err.message : '条形码生成失败（请检查内容与所选格式是否匹配）')
    }
  }, [text, format, width, height])

  useEffect(() => {
    generate()
  }, [generate])

  const download = () => {
    if (!dataUrl) return
    const a = document.createElement('a')
    a.href = dataUrl
    a.download = `barcode_${Date.now()}.png`
    a.click()
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="bc-text">
            内容
          </label>
          <input
            id="bc-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            spellCheck={false}
            placeholder="输入要编码的文本或数字…"
            className="w-full rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="bc-format">
            格式
          </label>
          <select
            id="bc-format"
            value={format}
            onChange={(e) => setFormat(e.target.value)}
            className="w-full rounded border-2 border-black p-2 text-sm font-bold outline-none focus:border-blue-600"
          >
            {FORMATS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="bc-width">
              线条宽度：{width}px
            </label>
            <input
              id="bc-width"
              type="range"
              min={1}
              max={4}
              step={0.1}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="bc-height">
              高度：{height}px
            </label>
            <input
              id="bc-height"
              type="range"
              min={30}
              max={200}
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>
        </div>

        <div className="rounded border-2 border-dashed border-gray-300 p-3 text-xs text-gray-500">
          <p className="font-bold">格式提示</p>
          <p className="mt-1">EAN-13 / EAN-8 / UPC-A / ITF-14 仅支持纯数字且位数有严格限制（EAN-13 需 12-13 位），CODE128 / CODE39 / CODE93 支持字母与符号。</p>
        </div>

        {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
      </div>

      <div>
        <div className="flex min-h-[200px] items-center justify-center overflow-auto rounded border-2 border-black bg-white p-6">
          {dataUrl ? (
            <img src={dataUrl} alt="条形码预览" className="max-w-full" />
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
