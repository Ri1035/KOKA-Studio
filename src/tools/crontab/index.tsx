import { useMemo, useState } from 'react'
import { CronExpressionParser } from 'cron-parser'
import cronstrue from 'cronstrue/i18n'
import CopyButton from '../../components/CopyButton'

const PRESETS: [string, string][] = [
  ['*/5 * * * *', '每 5 分钟'],
  ['0 * * * *', '每小时整点'],
  ['0 8 * * *', '每天 08:00'],
  ['0 9 * * 1-5', '工作日 09:00'],
  ['30 2 * * 1', '每周一 02:30'],
  ['0 0 1 * *', '每月 1 号 00:00'],
  ['0 0 * * 0', '每周日 00:00'],
]

const EXAMPLES = '*/5 * * * *'

export default function CrontabTool() {
  const [expr, setExpr] = useState(EXAMPLES)

  const result = useMemo(() => {
    const trimmed = expr.trim()
    if (!trimmed) return null
    try {
      const interval = CronExpressionParser.parse(trimmed)
      const next5: string[] = []
      for (let i = 0; i < 5; i++) {
        const d = interval.next().toDate()
        next5.push(d.toLocaleString('zh-CN', { hour12: false, weekday: 'short' }))
      }
      return {
        description: cronstrue.toString(trimmed, { locale: 'zh_CN' }),
        next: next5,
      }
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) }
    }
  }, [expr])

  return (
    <div className="space-y-5">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="cron-input">
          Cron 表达式（分 时 日 月 周）
        </label>
        <input
          id="cron-input"
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          spellCheck={false}
          placeholder="例如 */5 * * * *"
          className="w-full rounded border-2 border-black px-3 py-2.5 font-mono text-lg outline-none focus:border-blue-600"
        />
        <div className="mt-2 flex flex-wrap gap-2">
          {PRESETS.map(([cron, label]) => (
            <button
              key={cron}
              type="button"
              onClick={() => setExpr(cron)}
              className="rounded border-2 border-black bg-white px-2.5 py-1 font-mono text-xs font-bold transition-colors hover:bg-blue-600 hover:text-white"
            >
              {label} · {cron}
            </button>
          ))}
        </div>
      </div>

      {result && 'error' in result ? (
        <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">
          表达式无效：{result.error}
        </div>
      ) : (
        result && (
          <div className="space-y-4">
            <div className="rounded border-2 border-black bg-black p-4 text-white">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-widest text-white/50">人类可读描述</span>
                <CopyButton text={result.description} />
              </div>
              <p className="text-xl font-bold">{result.description}</p>
            </div>
            <div className="rounded border-2 border-black px-4 py-3">
              <div className="mb-2 text-sm font-bold text-gray-500">未来 5 次执行时间（本地时区）</div>
              <ul className="space-y-1.5 font-mono text-sm">
                {result.next.map((t, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 rounded px-2 py-1 hover:bg-gray-100">
                    <span className="text-gray-400">#{i + 1}</span>
                    <span>{t}</span>
                    <CopyButton text={t} label="" className="px-2 py-0.5 text-xs" />
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )
      )}
    </div>
  )
}
