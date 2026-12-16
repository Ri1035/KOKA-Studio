import { useCallback, useEffect, useRef, useState } from 'react'

let ioSeq = 0

/** 生成防冲突的虚拟文件系统输入/输出文件名（不依赖渲染期不纯调用） */
export function makeIoNames(
  fileName: string,
  outputExt: string,
): { inputName: string; outputName: string } {
  ioSeq += 1
  const ext = fileName.split('.').pop() || 'mp4'
  return {
    inputName: `input_${ioSeq}.${ext}`,
    outputName: `output_${ioSeq}.${outputExt}`,
  }
}

/**
 * 管理选中媒体文件及其本地预览 ObjectURL。
 * 在事件内创建并释放旧 URL，组件卸载时自动 revoke，避免 effect 内同步 setState 与内存泄漏。
 */
export function useSelectedMediaFile() {
  const [file, setFileState] = useState<File | null>(null)
  const [url, setUrl] = useState('')
  const urlRef = useRef('')

  const selectFile = useCallback((next: File | null) => {
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current)
      urlRef.current = ''
    }
    if (!next) {
      setFileState(null)
      setUrl('')
      return
    }
    const nextUrl = URL.createObjectURL(next)
    urlRef.current = nextUrl
    setFileState(next)
    setUrl(nextUrl)
  }, [])

  useEffect(() => {
    return () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current)
        urlRef.current = ''
      }
    }
  }, [])

  return { file, previewUrl: url, selectFile }
}
