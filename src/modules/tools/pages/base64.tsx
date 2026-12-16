import { useCallback, useRef, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

/** UTF-8 安全的 Base64 编码（分块处理大文本） */
function encodeText(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

/** UTF-8 安全的 Base64 解码 */
function decodeText(b64: string): string {
  const binary = atob(b64.trim())
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

type Mode = 'encode' | 'decode'

export default function Base64Tool() {
  const [mode, setMode] = useState<Mode>('encode')
  const [input, setInput] = useState('')
  const [output, setOutput] = useState('')
  const [error, setError] = useState('')
  const [imageData, setImageData] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleConvert = useCallback(() => {
    setError('')
    if (!input) {
      setOutput('')
      return
    }
    try {
      if (mode === 'encode') setOutput(encodeText(input))
      else setOutput(decodeText(input))
    } catch (err) {
      setOutput('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }, [input, mode])

  const handleImage = useCallback((file: File) => {
    const reader = new FileReader()
    reader.onload = () => setImageData(String(reader.result ?? ''))
    reader.onerror = () => setError('读取图片失败')
    reader.readAsDataURL(file)
  }, [])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['encode', '文本 → Base64'],
            ['decode', 'Base64 → 文本'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m)
              setOutput('')
              setError('')
            }}
            className={[
              'rounded-xl border border-black/10 px-4 py-2 text-sm font-bold transition-colors',
              mode === m ? 'bg-[#0071e3] text-white' : 'bg-white hover:bg-[#0077ed]/5',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
      </div>

      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="base64-input">
          {mode === 'encode' ? '输入文本' : '输入 Base64 字符串'}
        </label>
        <textarea
          id="base64-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          placeholder={mode === 'encode' ? '输入要编码的文本…' : '输入 Base64 字符串…'}
          className="h-32 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm outline-none focus:border-[#0071e3]"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleConvert}
          className="rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed]"
        >
          转换
        </button>
        <span className="ml-auto text-xs font-bold text-gray-400">
          {output ? `${new Blob([output]).size} 字符` : '等待转换'}
        </span>
      </div>

      {error ? (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>
      ) : (
        output && (
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-sm font-bold">结果</span>
              <CopyButton text={output} />
            </div>
            <pre className="max-h-64 overflow-auto rounded-xl border border-black/10 bg-black p-3 font-mono text-xs leading-relaxed text-white">
              {output}
            </pre>
          </div>
        )
      )}

      <div className="border-t-2 border-black pt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">图片 → Base64（data URL）</span>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={(e) => e.target.files?.[0] && handleImage(e.target.files[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-sm font-bold transition-colors hover:bg-[#0077ed]/5"
          >
            选择图片
          </button>
        </div>
        {imageData ? (
          <div className="flex flex-wrap items-start gap-4">
            <img src={imageData} alt="预览" className="h-24 rounded-xl border border-black/10" />
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex justify-end">
                <CopyButton text={imageData} />
              </div>
              <pre className="max-h-40 overflow-auto rounded-xl border border-black/10 bg-black p-3 font-mono text-xs text-white">
                {imageData}
              </pre>
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-500">选择一张图片，转换结果将显示为 data URL。</p>
        )}
      </div>
    </div>
  )
}
