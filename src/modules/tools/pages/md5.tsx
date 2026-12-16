import { useCallback, useRef, useState } from 'react'
import SparkMD5 from 'spark-md5'
import { CopyButton } from '../../../shared/CopyButton'

export default function Md5Tool() {
  const [input, setInput] = useState('')
  const [textHash, setTextHash] = useState('')
  const [fileHash, setFileHash] = useState('')
  const [fileName, setFileName] = useState('')
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const handleText = useCallback(() => {
    setError('')
    if (!input) {
      setTextHash('')
      return
    }
    setTextHash(SparkMD5.hash(input))
  }, [input])

  const handleFile = useCallback((file: File) => {
    setError('')
    setFileName(file.name)
    setFileHash('计算中…')
    const reader = new FileReader()
    reader.onload = () => {
      const spark = new SparkMD5.ArrayBuffer()
      spark.append(reader.result as ArrayBuffer)
      setFileHash(spark.end())
    }
    reader.onerror = () => {
      setFileHash('')
      setError('读取文件失败')
    }
    reader.readAsArrayBuffer(file)
  }, [])

  return (
    <div className="space-y-6">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="md5-text">
          文本 MD5
        </label>
        <textarea
          id="md5-text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          placeholder="输入要计算 MD5 的文本…"
          className="h-28 w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm outline-none focus:border-[#0071e3]"
        />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleText}
            className="rounded border border-transparent bg-[#0071e3] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#0077ed]"
          >
            计算 MD5
          </button>
          {textHash && (
            <span className="flex items-center gap-2 font-mono text-sm">
              <code className="rounded bg-black px-2 py-1 text-white">{textHash}</code>
              <CopyButton text={textHash} label="" className="px-2 py-1 text-xs" />
            </span>
          )}
        </div>
      </div>

      <div className="border-t-2 border-black pt-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-bold">文件 MD5</span>
          <input
            ref={fileRef}
            type="file"
            onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="rounded-xl border border-black/10 bg-white px-3 py-1.5 text-sm font-bold transition-colors hover:bg-[#0077ed]/5"
          >
            选择文件
          </button>
        </div>
        {fileName && (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-bold text-gray-600">{fileName}</span>
            {fileHash && (
              <span className="flex items-center gap-2 font-mono text-sm">
                <code className="rounded bg-black px-2 py-1 text-white">{fileHash}</code>
                {fileHash !== '计算中…' && <CopyButton text={fileHash} label="" className="px-2 py-1 text-xs" />}
              </span>
            )}
          </div>
        )}
      </div>

      {error && <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}
    </div>
  )
}
