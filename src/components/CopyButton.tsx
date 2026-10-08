import { useCallback, useRef, useState } from 'react'

interface CopyButtonProps {
  text: string
  label?: string
  className?: string
}

/** 复制到剪贴板按钮，带成功反馈 */
export default function CopyButton({ text, label = '复制', className = '' }: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const onCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopied(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(false), 1500)
  }, [text])

  return (
    <button
      type="button"
      onClick={onCopy}
      className={[
        'rounded border-2 border-black bg-black px-3 py-1.5 text-sm font-bold text-white transition-colors hover:bg-blue-600',
        copied ? 'bg-blue-600' : '',
        className,
      ].join(' ')}
    >
      {copied ? '已复制 ✓' : label}
    </button>
  )
}
