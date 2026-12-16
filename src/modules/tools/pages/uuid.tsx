import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

const COUNT_OPTIONS = [1, 5, 10, 50, 100] as const

export default function UuidTool() {
  const [count, setCount] = useState<number>(5)
  const [uppercase, setUppercase] = useState(false)

  const uuids = useMemo(() => {
    const list: string[] = []
    const seen = new Set<string>()
    while (seen.size < count) {
      const id = crypto.randomUUID()
      if (!seen.has(id)) {
        seen.add(id)
        list.push(id)
      }
    }
    return uppercase ? list.map((id) => id.toUpperCase()) : list
  }, [count, uppercase])

  const allText = uuids.join('\n')

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex flex-wrap gap-2">
          {COUNT_OPTIONS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setCount(n)}
              className={[
                'rounded-xl border border-black/10 px-4 py-2 font-mono text-sm font-bold transition-colors',
                count === n ? 'bg-[#0071e3] text-white' : 'bg-white hover:bg-[#0077ed]/5',
              ].join(' ')}
            >
              ×{n}
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm font-bold">
          <input
            type="checkbox"
            checked={uppercase}
            onChange={(e) => setUppercase(e.target.checked)}
            className="h-5 w-5 rounded-xl border border-black/10 accent-black"
          />
          大写
        </label>
      </div>

      <div className="rounded-xl border border-black/10 bg-black p-4 text-white">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs font-bold uppercase tracking-widest text-white/50">UUID v4（crypto.randomUUID）</span>
          <CopyButton text={allText} />
        </div>
        <ul className="space-y-1.5 font-mono text-sm">
          {uuids.map((id) => (
            <li key={id} className="flex items-center justify-between gap-3 rounded px-2 py-1 hover:bg-white/10">
              <span className="truncate">{id}</span>
              <CopyButton text={id} label="" className="shrink-0 px-2 py-0.5 text-xs" />
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
