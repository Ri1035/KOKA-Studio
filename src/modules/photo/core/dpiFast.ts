import { isJpeg, patchJpegDpi, readJpegDpi } from './dpi-jpeg'
import { isPng, patchPngDpi, readPngDpi } from './dpi-png'
import { detectFormat } from './format'
import { FORMAT_MIME, type ProcessMeta } from './types'

export interface DpiPatchResult {
  out: Uint8Array
  fmt: 'jpeg' | 'png'
  originalDpi: number | null
  dpi: number
}

/** 优先按真实文件头魔数识别 JPG/PNG（防止扩展名被改错导致修改 DPI 报错） */
function sniffDpiFormat(bytes: Uint8Array, fallbackFormat: string): 'jpeg' | 'png' | null {
  if (isPng(bytes)) return 'png'
  if (isJpeg(bytes)) return 'jpeg'
  if (fallbackFormat === 'jpeg' || fallbackFormat === 'png') return fallbackFormat
  return null
}

/** 读取输入中的原有 DPI 并写入目标 DPI（纯字节补丁，零像素解码） */
export function patchDpiWithMeta(
  inputBytes: Uint8Array,
  inputFormat: string,
  dpi?: number,
): DpiPatchResult {
  const fmt = sniffDpiFormat(inputBytes, inputFormat)
  if (!fmt || !dpi) throw new Error('修改 DPI 仅支持 JPG 和 PNG 格式')
  const originalDpi = fmt === 'jpeg' ? readJpegDpi(inputBytes) : readPngDpi(inputBytes)
  const out = fmt === 'jpeg' ? patchJpegDpi(inputBytes, dpi) : patchPngDpi(inputBytes, dpi)
  return { out, fmt, originalDpi, dpi }
}

/** 独立 DPI 修改快路径（不触发 @jsquash WASM 加载，直接完成处理） */
export function processDpiTask(
  buffer: ArrayBuffer,
  fileName: string,
  fileType: string,
  dpi?: number,
): { buffer: ArrayBuffer; mime: string; meta: ProcessMeta } {
  const inputFormat = detectFormat(fileName, fileType)
  const inputBytes = new Uint8Array(buffer)
  const { out, fmt, originalDpi, dpi: nextDpi } = patchDpiWithMeta(inputBytes, inputFormat, dpi)
  return {
    buffer: out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer,
    mime: FORMAT_MIME[fmt],
    meta: {
      width: 0,
      height: 0,
      originalWidth: 0,
      originalHeight: 0,
      reached: true,
      format: fmt,
      dpi: nextDpi,
      originalDpi,
    },
  }
}
