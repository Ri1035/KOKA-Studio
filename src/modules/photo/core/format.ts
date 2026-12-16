import type { FormatId } from './types'

/** 判断是否为 HEIC/HEIF 输入 */
export function isHeicFile(name: string, type: string): boolean {
  const ext = name.toLowerCase().split('.').pop() ?? ''
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    ext === 'heic' ||
    ext === 'heif'
  )
}

/** 从文件名与 MIME 类型推断图片格式（无 WASM 依赖，供主线程与 Worker 共用） */
export function detectFormat(name: string, mime: string): FormatId | 'heic' | 'unknown' {
  if (isHeicFile(name, mime)) return 'heic'
  const ext = name.toLowerCase().split('.').pop() ?? ''
  if (['jpg', 'jpeg', 'jpe', 'jfif'].includes(ext) || mime === 'image/jpeg') return 'jpeg'
  if (ext === 'png' || mime === 'image/png') return 'png'
  if (ext === 'webp' || mime === 'image/webp') return 'webp'
  if (ext === 'avif' || mime === 'image/avif') return 'avif'
  if (ext === 'gif' || mime === 'image/gif') return 'gif'
  if (ext === 'bmp' || mime === 'image/bmp') return 'unknown'
  return 'unknown'
}
