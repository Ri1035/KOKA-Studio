import { create } from 'zustand'

interface WorkbenchTransferState {
  pendingForPhoto: File[]
  pendingForEraser: File | null
  pendingForCollage: File[]
  sendToPhoto: (file: File) => void
  sendToEraser: (file: File) => void
  sendToCollage: (file: File) => void
  consumePhotoFiles: () => File[]
  consumeEraserFile: () => File | null
  consumeCollageFiles: () => File[]
}

/**
 * 跨工作台图像流转总线。
 * 图片工坊 / 框选消除 处理完成的结果可直接流转至拼图或另一工坊，无需下载后再上传。
 */
export const useWorkbenchTransfer = create<WorkbenchTransferState>((set, get) => ({
  pendingForPhoto: [],
  pendingForEraser: null,
  pendingForCollage: [],

  sendToPhoto: (file) => set((s) => ({ pendingForPhoto: [...s.pendingForPhoto, file] })),
  sendToEraser: (file) => set({ pendingForEraser: file }),
  sendToCollage: (file) => set((s) => ({ pendingForCollage: [...s.pendingForCollage, file] })),

  consumePhotoFiles: () => {
    const files = get().pendingForPhoto
    if (files.length > 0) set({ pendingForPhoto: [] })
    return files
  },
  consumeEraserFile: () => {
    const file = get().pendingForEraser
    if (file) set({ pendingForEraser: null })
    return file
  },
  consumeCollageFiles: () => {
    const files = get().pendingForCollage
    if (files.length > 0) set({ pendingForCollage: [] })
    return files
  },
}))
