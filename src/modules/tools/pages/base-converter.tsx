import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

const RADIXES = [2, 8, 10, 16] as const
type Radix = (typeof RADIXES)[number]

const LABELS: Record<Radix, string> = {
  2: '二进制 (2)',
  8: '八进制 (8)',
  10: '十进制 (10)',
  16: '十六进制 (16)',
}

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz'

/** 字符串数字在指定进制下是否合法 */
function isValidDigits(input: string, radix: Radix): boolean {
  if (input === '' || input === '-') return true
  const body = input.startsWith('-') ? input.slice(1) : input
  if (body === '') return false
  for (const ch of body.toLowerCase()) {
    if (DIGITS.indexOf(ch) < 0 || DIGITS.indexOf(ch) >= radix) return false
  }
  return true
}

/** 大数安全：任意进制字符串转目标进制字符串（支持负号），BigInt 保精度 */
function convert(input: string, from: Radix, to: Radix): string {
  const negative = input.startsWith('-')
  const body = (negative ? input.slice(1) : input).toLowerCase()
  if (body === '') return ''
  let big = BigInt(0)
  for (const ch of body) {
    big = big * BigInt(from) + BigInt(DIGITS.indexOf(ch))
  }
  if (big === 0n) return '0'
  let out = ''
  const base = BigInt(to)
  while (big > 0n) {
    out = DIGITS[Number(big % base)] + out
    big = big / base
  }
  return negative ? `-${out}` : out
}

export default function BaseConverter() {
  const [input, setInput] = useState('255')
  const [from, setFrom] = useState<Radix>(10)
  const [to, setTo] = useState<Radix>(16)

  const valid = useMemo(() => isValidDigits(input, from), [input, from])
  const result = useMemo(() => (valid && input !== '' && input !== '-' ? convert(input, from, to) : ''), [input, from, to, valid])

  return (
    <div className="space-y-6">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="base-input">
          输入数值
        </label>
        <input
          id="base-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          placeholder="输入一个数字"
          className="w-full rounded-xl border border-black/10 px-3 py-2.5 font-mono text-lg outline-none focus:border-[#0071e3]"
        />
        {!valid && <p className="mt-2 text-sm font-bold text-red-600">输入包含当前进制不支持的字符</p>}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="base-from">
            源进制
          </label>
          <select
            id="base-from"
            value={from}
            onChange={(e) => setFrom(Number(e.target.value) as Radix)}
            className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 font-mono outline-none focus:border-[#0071e3]"
          >
            {RADIXES.map((r) => (
              <option key={r} value={r}>
                {LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="base-to">
            目标进制
          </label>
          <select
            id="base-to"
            value={to}
            onChange={(e) => setTo(Number(e.target.value) as Radix)}
            className="w-full rounded-xl border border-black/10 bg-white px-3 py-2.5 font-mono outline-none focus:border-[#0071e3]"
          >
            {RADIXES.map((r) => (
              <option key={r} value={r}>
                {LABELS[r]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl border border-black/10 bg-black p-5 text-white">
        <div className="mb-1 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-widest text-white/50">
            转换结果（BigInt 精确，支持大数）
          </span>
          {result && <CopyButton text={result} />}
        </div>
        <p className="break-all font-mono text-2xl font-bold">{result || '—'}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          ['255', '10→16', 10, 16],
          ['11111111', '2→10', 2, 10],
          ['ff', '16→10', 16, 10],
          ['-42', '10→2', 10, 2],
        ].map(([value, label, f, t]) => (
          <button
            key={label as string}
            type="button"
            onClick={() => {
              setInput(value as string)
              setFrom(f as Radix)
              setTo(t as Radix)
            }}
            className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-xs font-bold transition-colors hover:bg-[#0077ed]/5"
          >
            {label} → {value as string}
          </button>
        ))}
      </div>
    </div>
  )
}
