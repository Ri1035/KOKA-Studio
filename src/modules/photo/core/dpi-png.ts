import { crc32 } from './crc32'
import {
  decodeUtf8,
  encodeUtf8,
  patchTiffDpi,
  patchXmpDpiText,
  readTiffDpi,
  readXmpDpi,
} from './dpi-meta'

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const CHUNK_IHDR = 0x49484452 // 'IHDR'
const CHUNK_PHYS = 0x70485973 // 'pHYs'
const CHUNK_EXIF = 0x65584966 // 'eXIf'
const CHUNK_ITXT = 0x69545874 // 'iTXt'
const CHUNK_TEXT = 0x74455874 // 'tEXt'
const CHUNK_IDAT = 0x49444154 // 'IDAT'
const CHUNK_IEND = 0x49454e44 // 'IEND'

function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, false)
}

/**
 * 将整数 DPI 换算为 PNG pHYs 的每米像素数（pixels per meter）。
 * 必须使用 Math.ceil 而非 Math.round：
 *   dpi <= Math.ceil(dpi / 0.0254) * 0.0254 < dpi + 0.0254
 * 这样无论下游软件（Windows / Photoshop / CorelDRAW / 印刷 RIP）使用 floor、截断 (int)
 * 还是 round 反算 DPI，都能严格得到目标整数（例如 801 不会因 800.989 截断退回 800，800 不会变 799）。
 */
export function dpiToPngPpu(dpi: number): number {
  return Math.ceil(dpi / 0.0254)
}

/** 是否为合法 PNG */
export function isPng(bytes: Uint8Array): boolean {
  if (bytes.length < 8) return false
  return PNG_SIG.every((b, i) => bytes[i] === b)
}

function buildChunk(type: number, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const v = new DataView(out.buffer)
  v.setUint32(0, data.length, false)
  v.setUint32(4, type, false)
  out.set(data, 8)
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false)
  return out
}

function buildPhysChunk(dpi: number): Uint8Array {
  const ppu = dpiToPngPpu(dpi)
  const data = new Uint8Array(9)
  const v = new DataView(data.buffer)
  v.setUint32(0, ppu, false)
  v.setUint32(4, ppu, false)
  data[8] = 1 // 单位：米
  return buildChunk(CHUNK_PHYS, data)
}

/** 解析并同步更新 PNG 的 iTXt / tEXt 块中的 XMP 分辨率字段 */
function patchPngTextXmp(type: number, data: Uint8Array, dpi: number): Uint8Array | null {
  const nul = data.indexOf(0)
  if (nul < 0) return null
  const keyword = decodeUtf8(data.subarray(0, nul))

  if (type === CHUNK_ITXT) {
    // keyword\0 + compressionFlag(1) + compressionMethod(1) + lang\0 + translatedKeyword\0 + text
    if (nul + 3 > data.length) return null
    const compFlag = data[nul + 1]
    if (compFlag !== 0) return null // 压缩态 iTXt 跳过，避免破坏结构
    const langEnd = data.indexOf(0, nul + 3)
    if (langEnd < 0) return null
    const transEnd = data.indexOf(0, langEnd + 1)
    if (transEnd < 0) return null
    const textBytes = data.subarray(transEnd + 1)
    const text = decodeUtf8(textBytes)
    if (keyword !== 'XML:com.adobe.xmp' && !text.includes('tiff:')) return null
    const { text: nextText, changed } = patchXmpDpiText(text, dpi)
    if (!changed) return null
    const nextBytes = encodeUtf8(nextText)
    const out = new Uint8Array(transEnd + 1 + nextBytes.length)
    out.set(data.subarray(0, transEnd + 1), 0)
    out.set(nextBytes, transEnd + 1)
    return out
  }

  if (type === CHUNK_TEXT) {
    const text = decodeUtf8(data.subarray(nul + 1))
    if (keyword !== 'XML:com.adobe.xmp' && !text.includes('tiff:')) return null
    const { text: nextText, changed } = patchXmpDpiText(text, dpi)
    if (!changed) return null
    const nextBytes = encodeUtf8(nextText)
    const out = new Uint8Array(nul + 1 + nextBytes.length)
    out.set(data.subarray(0, nul + 1), 0)
    out.set(nextBytes, nul + 1)
    return out
  }

  return null
}

function readPngTextXmpDpi(type: number, data: Uint8Array): number | null {
  const nul = data.indexOf(0)
  if (nul < 0) return null
  if (type === CHUNK_ITXT) {
    if (nul + 3 > data.length || data[nul + 1] !== 0) return null
    const langEnd = data.indexOf(0, nul + 3)
    if (langEnd < 0) return null
    const transEnd = data.indexOf(0, langEnd + 1)
    if (transEnd < 0) return null
    return readXmpDpi(decodeUtf8(data.subarray(transEnd + 1)))
  }
  if (type === CHUNK_TEXT) {
    return readXmpDpi(decodeUtf8(data.subarray(nul + 1)))
  }
  return null
}

/**
 * 修改 PNG 的 DPI（纯字节补丁，不解码像素、零画质损失）：
 * 1) 更新/插入唯一一个位于 IDAT 之前的标准 pHYs 块（采用 Math.ceil 防截断掉 1 DPI，并清除任何 IDAT 后非法残余 pHYs）；
 * 2) 若存在 eXIf 块：同步更新 TIFF IFD0 的 XResolution / YResolution / ResolutionUnit（兼容 Photoshop/CorelDRAW）；
 * 3) 若存在 iTXt / tEXt XMP 块：同步更新 tiff:XResolution / tiff:YResolution / tiff:ResolutionUnit。
 */
export function patchPngDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (!isPng(bytes)) throw new Error('不是有效的 PNG 文件')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  const outChunks: Uint8Array[] = [new Uint8Array(PNG_SIG)]
  const physChunk = buildPhysChunk(dpi)
  let sawIhdr = false
  let physInserted = false
  let offset = 8

  while (offset + 12 <= bytes.length) {
    const len = readU32(view, offset)
    const type = readU32(view, offset + 4)
    const chunkEnd = offset + 12 + len
    if (chunkEnd > bytes.length) throw new Error('PNG 块长度越界，文件可能损坏')

    if (type === CHUNK_IHDR) {
      sawIhdr = true
      outChunks.push(bytes.subarray(offset, chunkEnd))
    } else if (type === CHUNK_PHYS) {
      // 统一替换为唯一一个位于 IDAT 之前的合法 pHYs；丢弃重复或 IDAT 后的残余 pHYs
      if (!physInserted) {
        outChunks.push(physChunk)
        physInserted = true
      }
    } else if (type === CHUNK_IDAT) {
      // 保证 pHYs 一定出现在首个 IDAT 之前
      if (!physInserted) {
        outChunks.push(physChunk)
        physInserted = true
      }
      outChunks.push(bytes.subarray(offset, chunkEnd))
    } else if (type === CHUNK_EXIF) {
      const data = bytes.subarray(offset + 8, offset + 8 + len)
      const patched = patchTiffDpi(data, dpi)
      outChunks.push(patched ? buildChunk(CHUNK_EXIF, patched) : bytes.subarray(offset, chunkEnd))
    } else if (type === CHUNK_ITXT || type === CHUNK_TEXT) {
      const data = bytes.subarray(offset + 8, offset + 8 + len)
      const patched = patchPngTextXmp(type, data, dpi)
      outChunks.push(patched ? buildChunk(type, patched) : bytes.subarray(offset, chunkEnd))
    } else {
      outChunks.push(bytes.subarray(offset, chunkEnd))
    }

    offset = chunkEnd
    if (type === CHUNK_IEND) break
  }

  if (!sawIhdr) throw new Error('PNG 缺少 IHDR 块')
  if (!physInserted) {
    // 极端无 IDAT 的合成 PNG：插在 IHDR 后
    outChunks.splice(2, 0, physChunk)
  }

  let total = 0
  for (const c of outChunks) total += c.length
  const result = new Uint8Array(total)
  let pos = 0
  for (const c of outChunks) {
    result.set(c, pos)
    pos += c.length
  }
  return result
}

/** 回读 PNG 的 DPI（优先 pHYs，缺失时回退 eXIf 与 XMP） */
export function readPngDpi(bytes: Uint8Array): number | null {
  if (!isPng(bytes)) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 8
  let physDpi: number | null = null
  let exifDpi: number | null = null
  let xmpDpi: number | null = null

  while (offset + 12 <= bytes.length) {
    const len = readU32(view, offset)
    const type = readU32(view, offset + 4)
    const chunkEnd = offset + 12 + len
    if (chunkEnd > bytes.length) break

    if (type === CHUNK_PHYS && len === 9 && physDpi === null) {
      const unit = view.getUint8(offset + 16)
      if (unit === 1) {
        const ppu = readU32(view, offset + 8)
        if (ppu > 0) physDpi = ppu * 0.0254
      }
    } else if (type === CHUNK_EXIF && exifDpi === null) {
      exifDpi = readTiffDpi(bytes.subarray(offset + 8, offset + 8 + len))
    } else if ((type === CHUNK_ITXT || type === CHUNK_TEXT) && xmpDpi === null) {
      xmpDpi = readPngTextXmpDpi(type, bytes.subarray(offset + 8, offset + 8 + len))
    }

    offset = chunkEnd
    if (type === CHUNK_IEND) break
  }

  return physDpi ?? exifDpi ?? xmpDpi
}
