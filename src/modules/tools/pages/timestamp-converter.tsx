import { useEffect, useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

type Mode = 'ts2date' | 'date2ts'

function formatLocal(d: Date): string {
  return d.toLocaleString('zh-CN', { hour12: false })
}

function formatUtc(d: Date): string {
  return d.toUTCString()
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts
  const abs = Math.abs(diff)
  const unit = abs < 60_000 ? '秒' : abs < 3_600_000 ? '分钟' : abs < 86_400_000 ? '小时' : '天'
  const value =
    unit === '秒'
      ? Math.round(abs / 1000)
      : unit === '分钟'
        ? Math.round(abs / 60_000)
        : unit === '小时'
          ? Math.round(abs / 3_600_000)
          : Math.round(abs / 86_400_000)
  return diff >= 0 ? `${value} ${unit}后` : `${value} ${unit}前`
}

/** 识别输入是秒(10位)还是毫秒(13位)时间戳 */
function parseTimestamp(input: string): { ts: number; unit: '秒' | '毫秒' } | null {
  const trimmed = input.trim()
  if (!/^\d{1,15}$/.test(trimmed)) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n <= 0) return null
  if (trimmed.length >= 13 || n >= 1e12) return { ts: n, unit: '毫秒' }
  return { ts: n * 1000, unit: '秒' }
}

export default function TimestampConverter() {
  const [mode, setMode] = useState<Mode>('ts2date')
  const [tsInput, setTsInput] = useState('')
  const [dateInput, setDateInput] = useState('')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [])

  const parsed = useMemo(() => parseTimestamp(tsInput), [tsInput])
  const date = parsed ? new Date(parsed.ts) : null

  const dateToTs = useMemo(() => {
    if (!dateInput) return null
    const d = new Date(dateInput)
    if (Number.isNaN(d.getTime())) return null
    return { seconds: Math.floor(d.getTime() / 1000), millis: d.getTime() }
  }, [dateInput])

  return (
    <div className="space-y-6">
      {/* 模式切换 */}
      <div className="flex gap-2">
        {(
          [
            ['ts2date', '时间戳 → 日期'],
            ['date2ts', '日期 → 时间戳'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={[
              'rounded-xl border border-black/10 px-4 py-2 text-sm font-bold transition-colors',
              mode === m ? 'bg-[#0071e3] text-white' : 'bg-white hover:bg-[#0077ed]/5',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 当前时间 */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-black/10 bg-black p-4 text-white">
        <span className="text-xs font-bold uppercase tracking-widest text-white/50">当前时间戳</span>
        <span className="font-mono text-lg font-bold">{Math.floor(now / 1000)}</span>
        <span className="font-mono text-sm text-white/60">({now} ms)</span>
        <span className="ml-auto text-sm text-white/80">{formatLocal(new Date(now))}</span>
      </div>

      {mode === 'ts2date' ? (
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="ts-input">
              输入时间戳（自动识别秒 / 毫秒）
            </label>
            <div className="flex gap-2">
              <input
                id="ts-input"
                value={tsInput}
                onChange={(e) => setTsInput(e.target.value)}
                spellCheck={false}
                placeholder="例如 1700000000 或 1700000000000"
                className="flex-1 rounded-xl border border-black/10 px-3 py-2.5 font-mono outline-none focus:border-[#0071e3]"
              />
              <button
                type="button"
                onClick={() => setTsInput(String(Math.floor(Date.now() / 1000)))}
                className="rounded-xl border border-black/10 bg-white px-4 py-2 text-sm font-bold transition-colors hover:bg-[#0077ed]/5"
              >
                用当前时间
              </button>
            </div>
          </div>

          {date ? (
            <div className="space-y-2">
              {[
                ['识别单位', parsed!.unit],
                ['本地时间', formatLocal(date)],
                ['UTC 时间', formatUtc(date)],
                ['ISO 8601', date.toISOString()],
                ['相对时间', relativeTime(parsed!.ts)],
                ['年份', String(date.getFullYear())],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 rounded-xl border border-black/10 px-4 py-2.5">
                  <span className="text-sm font-bold text-gray-500">{label}</span>
                  <span className="flex items-center gap-2 font-mono text-sm">
                    <span>{value}</span>
                    {label !== '识别单位' && <CopyButton text={value} label="" className="px-2 py-1 text-xs" />}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            tsInput !== '' && <p className="text-sm font-bold text-red-600">请输入合法的数字时间戳</p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div>
            <label className="mb-2 block text-sm font-bold" htmlFor="date-input">
              选择日期时间（本地时区）
            </label>
            <input
              id="date-input"
              type="datetime-local"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full rounded-xl border border-black/10 px-3 py-2.5 font-mono outline-none focus:border-[#0071e3]"
            />
          </div>
          {dateToTs ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-4 rounded border border-transparent bg-[#0071e3] px-4 py-3 text-white">
                <span className="text-sm font-bold text-white/60">秒 (10 位)</span>
                <span className="flex items-center gap-2 font-mono text-lg font-bold">
                  {dateToTs.seconds}
                  <CopyButton text={String(dateToTs.seconds)} label="" className="px-2 py-1 text-xs" />
                </span>
              </div>
              <div className="flex items-center justify-between gap-4 rounded-xl border border-black/10 px-4 py-3">
                <span className="text-sm font-bold text-gray-500">毫秒 (13 位)</span>
                <span className="flex items-center gap-2 font-mono text-lg">
                  {dateToTs.millis}
                  <CopyButton text={String(dateToTs.millis)} label="" className="px-2 py-1 text-xs" />
                </span>
              </div>
            </div>
          ) : (
            dateInput !== '' && <p className="text-sm font-bold text-red-600">无效的日期时间</p>
          )}
        </div>
      )}
    </div>
  )
}
