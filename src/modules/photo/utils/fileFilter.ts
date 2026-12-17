import type { ModeId } from '../core/types'

export const ACCEPT_STATIC = '.jpg,.jpeg,.jpe,.jfif,.png,.webp,.avif,.gif,.bmp,.heic,.heif'

export function acceptForMode(mode: ModeId): string {
  if (mode === 'gif') return '.gif'
  if (mode === 'dpi') return '.jpg,.jpeg,.png'
  return ACCEPT_STATIC
}

export function filterFilesForMode(
  mode: ModeId,
  list: FileList | File[],
): { accepted: File[]; rejectedMessage: string | null } {
  const files = Array.from(list)
  if (mode === 'gif') {
    const ok = files.filter((f) => /\.gif$/i.test(f.name) || f.type === 'image/gif')
    return {
      accepted: ok,
      rejectedMessage: ok.length < files.length ? 'GIF 压缩模式仅接受 GIF 文件，其余已忽略' : null,
    }
  }
  if (mode === 'dpi') {
    const ok = files.filter((f) => /\.(jpe?g|png)$/i.test(f.name) || /image\/(jpeg|png)/.test(f.type))
    return {
      accepted: ok,
      rejectedMessage: ok.length < files.length ? '修改 DPI 仅支持 JPG / PNG，其余已忽略' : null,
    }
  }
  const ok = files.filter(
    (f) =>
      f.type.startsWith('image/') ||
      /\.(jpe?g|jpe|jfif|png|webp|avif|gif|bmp|heic|heif)$/i.test(f.name),
  )
  return {
    accepted: ok,
    rejectedMessage: ok.length < files.length ? '已自动忽略非图片文件' : null,
  }
}

export function formatChipsForMode(mode: ModeId): string[] {
  if (mode === 'dpi') return ['JPG', 'PNG']
  if (mode === 'gif') return ['GIF']
  if (mode === 'remove-bg') return ['JPG', 'PNG', 'WebP']
  return ['JPG', 'PNG', 'WebP', 'AVIF', 'GIF', 'BMP', 'HEIC']
}
