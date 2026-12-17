import { create } from 'zustand'
import { runTask } from '../workers/workerPool'
import { FORMAT_EXT, type ProcessMeta, type TaskSpec } from '../core/types'
import { outputName } from '../utils/format'

export type TaskStatus = 'pending' | 'running' | 'done' | 'error'

export interface TaskItem {
  id: string
  file: File
  name: string
  size: number
  /** 原图预览 URL（gif 动图可直接预览；heic 等无法预览时为空） */
  previewUrl: string | null
  /** 导入后异步探测出的原图真实像素宽高，用于处理前预估输出尺寸 */
  origWidth?: number
  origHeight?: number
  status: TaskStatus
  progressLabel?: string
  result?: {
    blob: Blob
    url: string
    size: number
    outName: string
    meta: ProcessMeta
  }
  error?: string
}

const MAX_FILES = 100

function makePreview(file: File): string | null {
  if (file.type.startsWith('image/') && !/heic|heif/i.test(file.type)) {
    return URL.createObjectURL(file)
  }
  return null
}

function probeDimensions(url: string): Promise<{ width: number; height: number } | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight })
      } else {
        resolve(null)
      }
    }
    img.onerror = () => resolve(null)
    img.src = url
  })
}

interface TaskState {
  tasks: TaskItem[]
  selectedId: string | null
  running: boolean
  addFiles: (files: File[]) => number
  selectTask: (id: string | null) => void
  removeTask: (id: string) => void
  clearAll: () => void
  startAll: (spec: TaskSpec) => Promise<void>
  startPending: (spec: TaskSpec) => Promise<void>
}

async function runBatch(
  targets: TaskItem[],
  spec: TaskSpec,
  set: (fn: (s: TaskState) => Partial<TaskState>) => void,
) {
  if (targets.length === 0) return
  set(() => ({ running: true }))

  const patch = (id: string, p: Partial<TaskItem>) =>
    set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, ...p } : t)) }))

  await Promise.all(
    targets.map(async (task) => {
      if (task.result?.url) URL.revokeObjectURL(task.result.url)
      let lastLabel = ''
      patch(task.id, { status: 'running', progressLabel: undefined, error: undefined, result: undefined })
      try {
        const { blob, meta } = await runTask(task.file, spec, (label) => {
          if (label !== lastLabel) {
            lastLabel = label
            patch(task.id, { progressLabel: label })
          }
        })
        const outName = outputName(task.name, FORMAT_EXT[meta.format])
        patch(task.id, {
          status: 'done',
          progressLabel: undefined,
          ...(meta.originalWidth > 0 && meta.originalHeight > 0
            ? { origWidth: meta.originalWidth, origHeight: meta.originalHeight }
            : {}),
          result: {
            blob,
            url: URL.createObjectURL(blob),
            size: blob.size,
            outName,
            meta,
          },
        })
      } catch (err) {
        patch(task.id, {
          status: 'error',
          progressLabel: undefined,
          error: err instanceof Error ? err.message : String(err),
        })
      }
    }),
  )
  set(() => ({ running: false }))
}

export const useTaskStore = create<TaskState>((set, get) => ({
  tasks: [],
  selectedId: null,
  running: false,

  addFiles: (files) => {
    const { tasks, selectedId } = get()
    const room = MAX_FILES - tasks.length
    const accepted = files.slice(0, Math.max(0, room))
    if (accepted.length === 0) return 0
    const items: TaskItem[] = accepted.map((file) => ({
      id: crypto.randomUUID(),
      file,
      name: file.name,
      size: file.size,
      previewUrl: makePreview(file),
      status: 'pending',
    }))
    const nextSelected = selectedId && tasks.some((t) => t.id === selectedId) ? selectedId : items[0].id
    set({ tasks: [...tasks, ...items], selectedId: nextSelected })

    // 异步探测原图真实像素尺寸，不阻塞导入
    for (const item of items) {
      if (!item.previewUrl) continue
      void probeDimensions(item.previewUrl).then((dim) => {
        if (!dim) return
        set((s) => {
          if (!s.tasks.some((t) => t.id === item.id)) return s
          return {
            tasks: s.tasks.map((t) =>
              t.id === item.id && !t.origWidth
                ? { ...t, origWidth: dim.width, origHeight: dim.height }
                : t,
            ),
          }
        })
      })
    }

    return accepted.length
  },

  selectTask: (id) => set({ selectedId: id }),

  removeTask: (id) => {
    const { tasks, selectedId } = get()
    const idx = tasks.findIndex((t) => t.id === id)
    if (idx === -1) return
    const target = tasks[idx]
    if (target.previewUrl) URL.revokeObjectURL(target.previewUrl)
    if (target.result) URL.revokeObjectURL(target.result.url)
    const remaining = tasks.filter((t) => t.id !== id)
    let nextSelected = selectedId
    if (selectedId === id) {
      nextSelected = remaining[idx]?.id ?? remaining[idx - 1]?.id ?? null
    }
    set({ tasks: remaining, selectedId: nextSelected })
  },

  clearAll: () => {
    for (const t of get().tasks) {
      if (t.previewUrl) URL.revokeObjectURL(t.previewUrl)
      if (t.result) URL.revokeObjectURL(t.result.url)
    }
    set({ tasks: [], selectedId: null })
  },

  startAll: async (spec) => {
    const pending = get().tasks.filter((t) => t.status !== 'running')
    await runBatch(pending, spec, set)
  },

  startPending: async (spec) => {
    const pending = get().tasks.filter((t) => t.status === 'pending')
    await runBatch(pending, spec, set)
  },
}))
