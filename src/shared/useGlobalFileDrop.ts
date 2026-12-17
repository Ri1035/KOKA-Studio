import { useEffect, useRef, useState } from 'react'

export interface UseGlobalFileDropOptions {
  enabled?: boolean
  onDropFiles: (files: FileList) => void
}

/**
 * 全页捕获阶段文件拖放 Hook：
 * - 统一在 window 捕获阶段接管 drop，防止子组件 stopPropagation 吞事件导致蒙层卡死；
 * - 通过 ref 持有回调，避免父组件重渲染导致 listener 误清理闪烁；
 * - 离窗边界判断 + dragend / blur / Esc / 无按键 pointermove 兜底，杜绝蒙层残留。
 */
export function useGlobalFileDrop({ enabled = true, onDropFiles }: UseGlobalFileDropOptions) {
  const [dragging, setDragging] = useState(false)
  const callbackRef = useRef(onDropFiles)

  useEffect(() => {
    callbackRef.current = onDropFiles
  }, [onDropFiles])

  useEffect(() => {
    if (!enabled) return

    const hasFiles = (dt: DataTransfer | null) =>
      Boolean(dt && Array.from(dt.types).includes('Files'))

    const dismiss = () => setDragging(false)

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      setDragging(true)
    }

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
      setDragging(true)
    }

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return
      const leftWindow =
        e.relatedTarget === null ||
        e.clientX <= 0 ||
        e.clientY <= 0 ||
        e.clientX >= window.innerWidth ||
        e.clientY >= window.innerHeight
      if (leftWindow) dismiss()
    }

    const onDrop = (e: DragEvent) => {
      dismiss()
      if (!e.dataTransfer?.files?.length) return
      e.preventDefault()
      callbackRef.current(e.dataTransfer.files)
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }

    const onPointerMove = (e: PointerEvent) => {
      if (e.buttons === 0) dismiss()
    }

    const onVisibilityChange = () => {
      if (document.hidden) dismiss()
    }

    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop, true)
    window.addEventListener('dragend', dismiss)
    window.addEventListener('blur', dismiss)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('pointermove', onPointerMove)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      dismiss()
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop, true)
      window.removeEventListener('dragend', dismiss)
      window.removeEventListener('blur', dismiss)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('pointermove', onPointerMove)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [enabled])

  return {
    dragging: enabled && dragging,
    dismiss: () => setDragging(false),
  }
}
