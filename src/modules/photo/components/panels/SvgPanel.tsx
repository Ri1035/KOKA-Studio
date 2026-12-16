import { useEffect, useRef, useState } from 'react'
import { Download, Sparkles, Upload, Wand2 } from 'lucide-react'
import { CopyButton } from '../../../../shared/CopyButton'
import { saveBlob } from '../../utils/download'

const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <circle cx="50" cy="50" r="40" fill="#0071e3"/>
  <rect x="35" y="35" width="30" height="30" rx="6" fill="#ffffff"/>
</svg>`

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

function makeSvgBlobUrl(svg: string): string {
  return URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
}

/** SVG 代码美化、SVGO 压缩优化与实时预览 */
export function SvgPanel() {
  const [input, setInput] = useState(DEFAULT_SVG)
  const [output, setOutput] = useState(DEFAULT_SVG)
  const [previewUrl, setPreviewUrl] = useState(() => makeSvgBlobUrl(DEFAULT_SVG))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const urlRef = useRef(previewUrl)

  const updatePreview = (svgText: string) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    const next = makeSvgBlobUrl(svgText)
    urlRef.current = next
    setPreviewUrl(next)
  }

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current)
    }
  }, [])

  const handleFormat = () => {
    try {
      const formatted = formatSvg(input)
      setOutput(formatted)
      updatePreview(formatted)
      setError('')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'SVG 格式化失败')
    }
  }

  const handleOptimize = async () => {
    setBusy(true)
    try {
      const { optimize } = await import('svgo/browser')
      const res = optimize(input, { multipass: true })
      setOutput(res.data)
      updatePreview(res.data)
      setError('')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'SVG 优化失败，请检查语法')
    } finally {
      setBusy(false)
    }
  }

  const srcBytes = new Blob([input]).size
  const outBytes = new Blob([output]).size
  const savedPct = srcBytes > 0 ? (((srcBytes - outBytes) / srcBytes) * 100).toFixed(1) : '0'

  return (
    <div className="panel" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <div className="input-row">
        <input
          ref={fileRef}
          type="file"
          accept=".svg,image/svg+xml"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) {
              void f.text().then((txt) => {
                setInput(txt)
                setOutput(txt)
                updatePreview(txt)
              })
            }
          }}
        />
        <button type="button" className="glossy-btn secondary small" onClick={() => fileRef.current?.click()}>
          <Upload size={14} /> 读取 .svg 文件
        </button>
        <button type="button" className="glossy-btn secondary small" onClick={handleFormat}>
          <Wand2 size={14} /> 格式化代码
        </button>
        <button type="button" className="glossy-btn small" disabled={busy} onClick={() => void handleOptimize()}>
          <Sparkles size={14} /> {busy ? '优化中…' : 'SVGO 压缩优化'}
        </button>
        <button
          type="button"
          className="glossy-btn secondary small"
          onClick={() => saveBlob(new Blob([output], { type: 'image/svg+xml' }), 'koka-optimized.svg')}
        >
          <Download size={14} /> 下载 SVG
        </button>
      </div>

      <div className="svg-editor-grid">
        <div className="field" style={{ minWidth: 0 }}>
          <span className="field-label">SVG 源码（{(srcBytes / 1024).toFixed(1)} KB）</span>
          <textarea
            className="b64-textarea"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
          />
        </div>
        <div className="field" style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="field-label">
              输出结果（{(outBytes / 1024).toFixed(1)} KB · 节省 {savedPct}%）
            </span>
            <CopyButton text={output} label="复制代码" />
          </div>
          <textarea
            className="b64-textarea"
            value={output}
            onChange={(e) => setOutput(e.target.value)}
            spellCheck={false}
          />
        </div>
      </div>

      {error && <div className="task-error">{error}</div>}

      {previewUrl && (
        <div className="svg-preview-box">
          <img src={previewUrl} alt="SVG 预览" />
        </div>
      )}
    </div>
  )
}
