import { useMemo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { CopyButton } from '../../../shared/CopyButton'

const DEFAULT_MD = `# Markdown 预览

## 特性

- **GFM 支持**：表格、任务列表、删除线
- **实时渲染**：输入即预览

| 功能 | 状态 |
| --- | --- |
| 表格 | ✅ |
| 代码块 | ✅ |
| 链接 | ✅ |

\`\`\`ts
function hello(name: string) {
  return \`你好，\${name}\`
}
\`\`\`

> 全部渲染在本地完成，内容不会上传。

[返回首页](/) · ~~删除线~~ · \`行内代码\`
`

export default function MarkdownTool() {
  const [input, setInput] = useState(DEFAULT_MD)

  const wordCount = useMemo(() => {
    const text = input.replace(/\s+/g, '')
    return text.length
  }, [input])

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div>
        <label className="mb-2 block text-sm font-bold" htmlFor="md-input">
          Markdown 源码
        </label>
        <textarea
          id="md-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          className="h-[480px] w-full resize-y rounded-xl border border-black/10 p-3 font-mono text-sm leading-relaxed outline-none focus:border-[#0071e3]"
        />
        <div className="mt-1 flex items-center justify-between">
          <p className="text-xs text-gray-500">约 {wordCount} 字符</p>
          <button
            type="button"
            onClick={() => setInput(DEFAULT_MD)}
            className="rounded-xl border border-black/10 bg-white px-2 py-1 text-xs font-bold transition-colors hover:bg-[#0077ed]/5"
          >
            恢复示例
          </button>
        </div>
      </div>
      <div>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-bold">渲染结果</span>
          <CopyButton text={input} label="复制 Markdown" />
        </div>
        <div className="prose-sm h-[480px] max-w-none overflow-auto rounded-xl border border-black/10 bg-white p-4 md-markdown">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{input}</ReactMarkdown>
        </div>
      </div>
    </div>
  )
}
