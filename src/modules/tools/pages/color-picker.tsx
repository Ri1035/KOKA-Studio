import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'
import { formatAll, hexToRgb, parseColor, rgbToHex, readableTextColor, type RGB } from '../lib/color'

/** 常用色板 */
const PALETTE = [
  '#000000', '#FFFFFF', '#F44336', '#E91E63', '#9C27B0', '#673AB7',
  '#3F51B5', '#2196F3', '#03A9F4', '#00BCD4', '#009688', '#4CAF50',
  '#8BC34A', '#CDDC39', '#FFEB3B', '#FFC107', '#FF9800', '#FF5722',
  '#795548', '#607D8B', '#F8BBD0', '#B3E5FC', '#C8E6C9', '#FFF9C4',
]

/** 浏览器是否支持 EyeDropper */
const supportsEyeDropper = typeof window !== 'undefined' && 'EyeDropper' in window

interface EyeDropperLike {
  open(): Promise<{ sRGBHex: string }>
}

export default function ColorPicker() {
  const [input, setInput] = useState('#2196F3')
  const [message, setMessage] = useState('')

  const rgb: RGB | null = useMemo(() => parseColor(input), [input])

  const pickColor = async () => {
    setMessage('')
    if (!supportsEyeDropper) {
      setMessage('当前浏览器不支持屏幕取色（需 Chrome/Edge 105+），可使用下方色板或手动输入。')
      return
    }
    try {
      const EyeDropperCtor = (window as unknown as { EyeDropper?: new () => EyeDropperLike }).EyeDropper
      if (!EyeDropperCtor) {
        setMessage('当前浏览器不支持屏幕取色（需 Chrome/Edge 105+），可使用下方色板或手动输入。')
        return
      }
      const result = await new EyeDropperCtor().open()
      setInput(result.sRGBHex.toUpperCase())
    } catch {
      // 用户取消取色
    }
  }

  const handleNativeChange = (hex: string) => {
    setInput(hex.toUpperCase())
  }

  const handleTextChange = (v: string) => {
    setInput(v)
    setMessage(v.trim() && !parseColor(v) ? '无法识别，支持 HEX / RGB / HSL / HSV 等格式' : '')
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span className="mb-2 block text-sm font-bold">当前颜色</span>
          <div className="flex items-center gap-3">
            <input
              type="color"
              value={rgb ? rgbToHex(rgb) : '#000000'}
              onChange={(e) => handleNativeChange(e.target.value)}
              className="h-12 w-20 cursor-pointer rounded-xl border border-black/10 p-1"
              aria-label="选择颜色"
            />
            <span
              className="h-12 w-12 rounded-xl border border-black/10"
              style={{ backgroundColor: rgb ? rgbToHex(rgb) : '#000000' }}
              aria-hidden
            />
          </div>
        </div>
        <button
          type="button"
          onClick={pickColor}
          className="rounded border border-transparent bg-[#0071e3] px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-[#0077ed]"
        >
          🎯 屏幕取色
        </button>
        {supportsEyeDropper && (
          <p className="pb-2 text-xs text-gray-400">点击后鼠标移动到屏幕任意位置取色</p>
        )}
      </div>

      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="cp-input">
          颜色值
        </label>
        <input
          id="cp-input"
          value={input}
          onChange={(e) => handleTextChange(e.target.value)}
          spellCheck={false}
          className="w-full rounded-xl border border-black/10 p-3 font-mono text-sm outline-none focus:border-[#0071e3]"
        />
        {message && <p className="mt-1 text-xs font-bold text-red-500">{message}</p>}
      </div>

      {rgb && (
        <div
          className="rounded-xl border border-black/10 p-4"
          style={{ backgroundColor: rgbToHex(rgb), color: readableTextColor(rgb) }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(formatAll(rgb)).map(([name, value]) => (
              <div key={name} className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase tracking-widest opacity-70">{name}</span>
                <span className="break-all font-mono text-sm font-bold">{value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold">常用色板</span>
          {rgb && <CopyButton text={rgbToHex(rgb)} />}
        </div>
        <div className="grid grid-cols-8 gap-2 sm:grid-cols-12">
          {PALETTE.map((hex) => {
            const active = rgb ? rgbToHex(rgb).toLowerCase() === hex.toLowerCase() : false
            return (
              <button
                key={hex}
                type="button"
                onClick={() => setInput(hex.toUpperCase())}
                title={hex}
                aria-label={`选择颜色 ${hex}`}
                className={[
                  'aspect-square rounded border-2 transition-transform hover:scale-110',
                  active ? 'border-blue-600 ring-2 ring-blue-600' : 'border-black/20',
                ].join(' ')}
                style={{ backgroundColor: hex }}
              />
            )
          })}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span className="text-xs text-gray-500">示例：</span>
          {['#FF5733', '#4CAF50', '#9C27B0', '#00BCD4'].map((h) => {
            const rgbv = hexToRgb(h)
            return rgbv ? (
              <button
                key={h}
                type="button"
                onClick={() => setInput(h.toUpperCase())}
                className="rounded-xl border border-black/10 px-2 py-1 font-mono text-xs font-bold transition-colors hover:bg-[#0077ed]/5"
              >
                {h}
              </button>
            ) : null
          })}
        </div>
      </div>
    </div>
  )
}
