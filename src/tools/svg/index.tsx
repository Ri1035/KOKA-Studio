import { useState } from 'react'
import { optimize } from 'svgo/browser'
import CopyButton from '../../components/CopyButton'

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="40" fill="#2196F3"/>
  <rect x="35" y="35" width="30" height="30" fill="#FFFFFF"/>
</svg>`

/** 简单 XML 格式化（SVG 场景足够，不解析文本节点） */
function formatSvg(xml: string): string {
  const lines = xml.replace(/></g, '>\n<').split('\n')
  const out: string[] = []
  let indent = 0
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (/^<!--/.test(line) || /^<\?/.test(line)) {
      out.push('  '.repeat(indent) + line)
      continue
    }
    if (/^<\//.test(line)) {
      indent = Math.max(0, indent - 1)
      out.push('  '.repeat(indent) + line)
    } else if (/\/>$/.test(line) || /^<!/.test(line)) {
      out.push('  '.repeat(indent) + line)
    } else {
      out.push('  '.repeat(indent) + line)
      indent += 1
    }
  }
  return out.join('\n')
}

function svgToPreviewUrl(svg: string): string {
  return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
}

export default function SvgTool() {
  const [input, setInput] = useState(DEFAULT_SVG)
  const [output, setOutput] = useState(DEFAULT_SVG)
  const [previewUrl, setPreviewUrl] = useState(() => svgToPreviewUrl(DEFAULT_SVG))
  const [error, setError] = useState('')
  const [sourceSize, setSourceSize] = useState(new Blob([DEFAULT_SVG]).size)

  const handleInput = (v: string) => {
    setInput(v)
    setSourceSize(new Blob([v]).size)
  }

  const format = () => {
    try {
      const formatted = formatSvg(input)
      setOutput(formatted)
      setPreviewUrl(svgToPreviewUrl(formatted))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : '格式化失败')
    }
  }

  const optimizeSvg = () => {
    try {
      const result = optimize(input, { multipass: true })
      setOutput(result.data)
      setPreviewUrl(svgToPreviewUrl(result.data))
      setError('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SVG 优化失败，请检查格式')
    }
  }

  const download = () => {
    const a = document.createElement('a')
    a.href = svgToPreviewUrl(output)
    a.download = `optimized_${Date.now()}.svg`
    a.click()
  }

  const outputSize = new Blob([output]).size
  const saved = sourceSize > 0 ? (((sourceSize - outputSize) / sourceSize) * 100).toFixed(1) : '0'

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="svg-input">
            SVG 源码
          </label>
          <textarea
            id="svg-input"
            value={input}
            onChange={(e) => handleInput(e.target.value)}
            spellCheck={false}
            className="h-80 w-full resize-y rounded border-2 border-black p-3 font-mono text-xs leading-relaxed outline-none focus:border-blue-600"
          />
          <p className="mt-1 text-xs text-gray-500">源码 {(sourceSize / 1024).toFixed(1)} KB</p>
        </div>
        <div>
          <label className="mb-2 block text-sm font-bold" htmlFor="svg-output">
            结果
          </label>
          <textarea
            id="svg-output"
            value={output}
            onChange={(e) => setOutput(e.target.value)}
            spellCheck={false}
            className="h-80 w-full resize-y rounded border-2 border-black bg-black p-3 font-mono text-xs leading-relaxed text-white outline-none focus:border-blue-600"
          />
          <div className="mt-1 flex items-center justify-between">
            <p className="text-xs text-gray-500">
              结果 {(outputSize / 1024).toFixed(1)} KB
              <span className={Number(saved) >= 0 ? 'text-green-600' : 'text-red-600'}>（节省 {saved}%）</span>
            </p>
            <CopyButton text={output} />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={format}
          className="rounded border-2 border-black bg-black px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-blue-600"
        >
          格式化
        </button>
        <button
          type="button"
          onClick={optimizeSvg}
          className="rounded border-2 border-black bg-blue-600 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-black"
        >
          SVGO 优化
        </button>
        <button
          type="button"
          onClick={download}
          className="rounded border-2 border-black bg-white px-4 py-2 text-sm font-bold transition-colors hover:bg-red-500 hover:text-white"
        >
          下载 SVG
        </button>
      </div>

      {error && <div className="rounded border-2 border-red-500 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

      {previewUrl && (
        <div>
          <span className="mb-2 block text-sm font-bold">预览</span>
          <div className="flex min-h-40 items-center justify-center rounded border-2 border-black bg-white p-6">
            <img src={previewUrl} alt="SVG 预览" className="max-h-64 max-w-full" />
          </div>
        </div>
      )}

      <div className="rounded border-2 border-dashed border-gray-300 p-3 text-xs text-gray-500">
        <p className="font-bold">说明</p>
        <p className="mt-1">格式化：统一缩进方便阅读；SVGO 优化：自动移除无用属性、合并路径、精简数字，SVG 更小且视觉不变。</p>
      </div>
    </div>
  )
}
