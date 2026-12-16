import { create } from 'zustand'

interface WorkbenchTransferState {
  pendingForPhoto: File[]
  pendingForEraser: File | null
  pendingForCollage: File[]
  sendToPhoto: (file: File) => void
  sendToEraser: (file: File) => void
  sendToCollage: (file: File) => void
  sendManyToCollage: (files: File[]) => void
  consumePhotoFiles: () => File[]
  consumeEraserFile: () => File | null
  consumeCollageFiles: () => File[]
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  bmp: 'image/bmp',
}

export function isTransferableImageName(name: string): boolean {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  return ext in IMAGE_MIME_BY_EXT
}

export function blobToTransferFile(blob: Blob, name: string): File {
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  const type = blob.type || IMAGE_MIME_BY_EXT[ext] || 'image/png'
  return new File([blob], name, { type })
}

/**
 * 跨工作台图像流转总线。
 * 图片工坊 / 框选消除 / 音视频工坊 处理完成的结果可直接流转至另一工坊，无需下载后再上传。
 */
export const useWorkbenchTransfer = create<WorkbenchTransferState>((set, get) => ({
  pendingForPhoto: [],
  pendingForEraser: null,
  pendingForCollage: [],

  sendToPhoto: (file) => set((s) => ({ pendingForPhoto: [...s.pendingForPhoto, file] })),
  sendToEraser: (file) => set({ pendingForEraser: file }),
  sendToCollage: (file) => set((s) => ({ pendingForCollage: [...s.pendingForCollage, file] })),
  sendManyToCollage: (files) =>
    set((s) => ({ pendingForCollage: [...s.pendingForCollage, ...files] })),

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
