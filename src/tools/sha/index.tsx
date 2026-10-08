import { useCallback, useRef, useState } from 'react'
import CopyButton from '../../components/CopyButton'

const ALGORITHMS = ['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'] as const
type Algorithm = (typeof ALGORITHMS)[number]

async function digestBytes(data: ArrayBuffer, algorithm: Algorithm): Promise<string> {
  const buf = await crypto.subtle.digest(algorithm, data)
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

export default function ShaTool() {
  const [algorithm, setAlgorithm] = useState<Algorithm>('SHA-256')
  const [input, setInput] = useState('')
  const [textHash, setTextHash] = useState('')
  const [fileHash, setFileHash] = useState('')
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleText = useCallback(async () => {
    setError('')
    if (!input) {
      setTextHash('')
      return
    }
    try {
      setBusy(true)
      const data = new TextEncoder().encode(input)
      setTextHash(await digestBytes(data.buffer, algorithm))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }, [input, algorithm])

  const handleFile = useCallback(
    async (file: File) => {
      setError('')
      setFileName(file.name)
      setFileHash('计算中…')
      try {
        const buf = await file.arrayBuffer()
        setFileHash(await digestBytes(buf, algorithm))
      } catch (err) {
        setFileHash('')
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [algorithm],
  )

  return (
    <div className="space-y-6">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="sha-alg">
          哈希算法（Web Crypto 原生，数据不出浏览器）
        </label>
        <div className="flex flex-wrap gap-2">
          {ALGORITHMS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setAlgorithm(a)}
              className={[
                'rounded border-2 border-black px-4 py-2 font-mono text-sm font-bold transition-colors',
                algorithm === a ? 'bg-red-500 text-white' : 'bg-white hover:bg-blue-600 hover:text-white',
              ].join(' ')}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="sha-text">
          文本哈希
        </label>
        <textarea
          id="sha-text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          placeholder="输入要计算哈希的文本…"
          className="h-28 w-full resize-y rounded border-2 border-black p-3 font-mono text-sm outline-none focus:border-blue-600"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleText}
            disabled={busy}
            className="rounded border-2 border-black bg-black px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-600 disabled:opacity-50"
          >
            计算哈希
          </button>
          {textHash && (
            <span className="flex items-center gap-2 font-mono text-sm">
              <code className="max-w-xl break-all rounded bg-black px-2 py-1 text-white">{textHash}</code>
              <CopyButton text={textHash} label="" className="px-2 py-1 text-xs" />
            </span>
          )}
        </div>
      </div>

      <div className="border-t-2 border-black pt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">文件哈希（{algorithm}）</span>
          <input
            ref={fileRef}
            type="file"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded border-2 border-black bg-white px-3 py-1.5 text-sm font-bold transition-colors hover:bg-blue-600 hover:text-white"
          >
            选择文件
          </button>
        </div>
        {fileName && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold text-gray-600">{fileName}</span>
            {fileHash && (
              <span className="flex items-center gap-2 font-mono text-sm">
                <code className="max-w-xl break-all rounded bg-black px-2 py-1 text-white">{fileHash}</code>
                {fileHash !== '计算中…' && <CopyButton text={fileHash} label="" className="px-2 py-1 text-xs" />}
              </span>
            )}
          </div>
        )}
      </div>

      {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
    </div>
  )
}
