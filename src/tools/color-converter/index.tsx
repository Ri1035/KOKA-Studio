import { useMemo, useState } from 'react'
import CopyButton from '../../components/CopyButton'
import { formatAll, parseColor, readableTextColor, rgbToHex, type RGB } from '../../lib/color'

const EXAMPLES = ['#FF5733', 'rgb(52, 152, 219)', 'hsl(210, 80%, 45%)', 'hsv(0, 100%, 100%)', 'cmyk(0%, 100%, 100%, 0%)', 'lab(50, 50, 0)', 'xyz(41.24, 21.26, 1.93)']

export default function ColorConverter() {
  const [input, setInput] = useState('#FF5733')
  const [error, setError] = useState('')

  const result = useMemo<{ rgb: RGB; formats: Record<string, string> } | null>(() => {
    const rgb = parseColor(input)
    if (!rgb) return null
    return { rgb, formats: formatAll(rgb) }
  }, [input])

  const handleChange = (v: string) => {
    setInput(v)
    setError(v.trim() && !parseColor(v) ? '无法识别该颜色格式，支持 HEX / RGB / HSL / HSV / CMYK / LAB / XYZ' : '')
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="cc-input">
          输入颜色（支持 HEX / RGB / HSL / HSV / CMYK / LAB / XYZ）
        </label>
        <input
          id="cc-input"
          value={input}
          onChange={(e) => handleChange(e.target.value)}
          spellCheck={false}
          placeholder="例如 #FF5733 或 rgb(255, 87, 51)"
          className="w-full rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => handleChange(ex)}
              className="rounded border-2 border-black bg-white px-2 py-1 font-mono text-xs font-bold transition-colors hover:bg-blue-600 hover:text-white"
            >
              {ex}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>
      ) : result ? (
        <>
          <div
            className="flex h-28 items-center justify-center rounded border-2 border-black"
            style={{ backgroundColor: rgbToHex(result.rgb), color: readableTextColor(result.rgb) }}
          >
            <span className="text-2xl font-black tracking-tight">{result.formats.HEX}</span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(result.formats).map(([name, value]) => (
              <div key={name} className="rounded border-2 border-black bg-white p-3">
                <div className="mb-1 flex items-center justify-between">
                  <span className="text-xs font-black uppercase tracking-widest text-gray-400">{name}</span>
                  <CopyButton text={value} />
                </div>
                <p className="break-all font-mono text-sm font-bold">{value}</p>
              </div>
            ))}
          </div>

          <div className="rounded border-2 border-dashed border-gray-300 p-3 text-xs text-gray-500">
            <p className="font-bold">色值说明</p>
            <p className="mt-1">
              HEX/RGB/HSL/HSV 用于屏幕显示；CMYK 用于印刷；XYZ 与 LAB 为设备无关色彩空间（D65 参考白，sRGB 标准），LAB 更接近人眼感知。
            </p>
          </div>
        </>
      ) : (
        <p className="text-sm text-gray-500">输入一个颜色值，自动转换到全部格式。</p>
      )}
    </div>
  )
}
