import {
  buildMinimalTiffExif,
  decodeUtf8,
  encodeUtf8,
  patchTiffDpi,
  patchXmpDpiText,
  readTiffDpi,
  readXmpDpi,
} from './dpi-meta'

const SIG_JFIF = [0x4a, 0x46, 0x49, 0x46, 0x00] // 'JFIF\0'
const SIG_EXIF = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00] // 'Exif\0\0'
const SIG_XMP = Array.from('http://ns.adobe.com/xap/1.0/\0', (c) => c.charCodeAt(0))
const SIG_PS = Array.from('Photoshop 3.0\0', (c) => c.charCodeAt(0))
const SIG_8BIM = [0x38, 0x42, 0x49, 0x4d] // '8BIM'

function matchSig(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  if (offset + sig.length > bytes.length) return false
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false
  }
  return true
}

function buildSegment(marker: number, payload: Uint8Array): Uint8Array {
  const segLen = payload.length + 2
  const out = new Uint8Array(4 + payload.length)
  out[0] = 0xff
  out[1] = marker
  out[2] = (segLen >>> 8) & 0xff
  out[3] = segLen & 0xff
  out.set(payload, 4)
  return out
}

function buildJfifSegment(dpi: number): Uint8Array {
  const payload = new Uint8Array(14)
  const v = new DataView(payload.buffer)
  payload.set(SIG_JFIF, 0)
  payload[5] = 1
  payload[6] = 2 // JFIF 1.02
  payload[7] = 1 // 单位：点/英寸
  v.setUint16(8, dpi, false)
  v.setUint16(10, dpi, false)
  return buildSegment(0xe0, payload)
}

function buildExifSegment(tiff: Uint8Array): Uint8Array {
  const payload = new Uint8Array(SIG_EXIF.length + tiff.length)
  payload.set(SIG_EXIF, 0)
  payload.set(tiff, SIG_EXIF.length)
  return buildSegment(0xe1, payload)
}

/** 读取 Photoshop APP13 8BIM 0x03ED (ResolutionInfo) 中的水平 DPI */
function readPhotoshopIrbDpi(payload: Uint8Array): number | null {
  let pos = SIG_PS.length
  const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength)
  while (pos + 12 <= payload.length) {
    if (!matchSig(payload, pos, SIG_8BIM)) break
    const resId = v.getUint16(pos + 4, false)
    const nameLen = payload[pos + 6]
    // Pascal 字符串（1 字节长度 + nameLen）需补齐至偶数总长
    const nameBlock = (1 + nameLen + 1) & ~1
    const sizePos = pos + 6 + nameBlock
    if (sizePos + 4 > payload.length) break
    const resSize = v.getUint32(sizePos, false)
    const dataPos = sizePos + 4
    if (dataPos + resSize > payload.length) break

    if (resId === 0x03ed && resSize >= 16) {
      // ResolutionInfo: hRes(Fixed 16.16) + hResUnit(u16: 1=ppi,2=ppcm) + widthUnit(u16) + vRes + vResUnit + heightUnit
      const hFixed = v.getUint32(dataPos, false)
      const hUnit = v.getUint16(dataPos + 4, false)
      const hVal = hFixed / 65536
      if (hVal > 0) {
        if (hUnit === 2) return hVal * 2.54
        return hVal
      }
    }

    pos = dataPos + ((resSize + 1) & ~1)
  }
  return null
}

/** 原地修改 Photoshop APP13 8BIM 0x03ED (ResolutionInfo) 的分辨率为指定 DPI */
function patchPhotoshopIrbDpi(payload: Uint8Array, dpi: number): Uint8Array | null {
  let pos = SIG_PS.length
  const v = new DataView(payload.buffer, payload.byteOffset, payload.byteLength)
  while (pos + 12 <= payload.length) {
    if (!matchSig(payload, pos, SIG_8BIM)) break
    const resId = v.getUint16(pos + 4, false)
    const nameLen = payload[pos + 6]
    const nameBlock = (1 + nameLen + 1) & ~1
    const sizePos = pos + 6 + nameBlock
    if (sizePos + 4 > payload.length) break
    const resSize = v.getUint32(sizePos, false)
    const dataPos = sizePos + 4
    if (dataPos + resSize > payload.length) break

    if (resId === 0x03ed && resSize >= 16) {
      const out = new Uint8Array(payload)
      const ov = new DataView(out.buffer)
      const fixed = (dpi * 65536) >>> 0
      ov.setUint32(dataPos, fixed, false)
      ov.setUint16(dataPos + 4, 1, false) // 1 = pixels per inch
      ov.setUint32(dataPos + 8, fixed, false)
      ov.setUint16(dataPos + 12, 1, false) // 1 = pixels per inch
      return out
    }

    pos = dataPos + ((resSize + 1) & ~1)
  }
  return null
}

/** 是否为合法 JPEG（以 SOI 0xFF 0xD8 开头） */
export function isJpeg(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8
}

/**
 * 修改 JPEG 的 DPI（纯字节补丁，不重编码、零画质损失）：
 * 1) JFIF APP0：更新单位=1（点/英寸）与 X/Y density；无 APP0 时在 SOI 后插入；
 * 2) EXIF APP1：直接二进制更新 TIFF IFD0（支持 II/MM，不破坏 MakerNotes）；无 EXIF 时插入标准最小 EXIF；
 * 3) Photoshop APP13 (8BIM 0x03ED)：若存在则同步更新 ResolutionInfo（Photoshop / CorelDRAW 最高优先级）；
 * 4) XMP APP1：若存在则同步更新 tiff:XResolution / tiff:YResolution / tiff:ResolutionUnit。
 */
export function patchJpegDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (!isJpeg(bytes)) {
    throw new Error('不是有效的 JPEG 文件')
  }

  const chunks: Uint8Array[] = [bytes.subarray(0, 2)] // SOI
  let pos = 2
  let hasJfif = false
  let hasExif = false
  let insertAfterIndex = 1 // 若缺 JFIF/EXIF，插在 SOI 之后

  while (pos + 2 <= bytes.length && bytes[pos] === 0xff) {
    // 跳过填充 0xFF
    while (pos + 1 < bytes.length && bytes[pos + 1] === 0xff) pos++
    if (pos + 2 > bytes.length) break
    const m = bytes[pos + 1]

    // 遇到 SOS / EOI：剩余整段原样复制并停止扫描
    if (m === 0xda || m === 0xd9) break

    // 无长度独立标记（RST0-RST7 / TEM）
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      chunks.push(bytes.subarray(pos, pos + 2))
      pos += 2
      continue
    }

    if (pos + 4 > bytes.length) break
    const len = (bytes[pos + 2] << 8) | bytes[pos + 3]
    const segEnd = pos + 2 + len
    if (len < 2 || segEnd > bytes.length) break

    const payload = bytes.subarray(pos + 4, segEnd)

    if (m === 0xe0 && matchSig(payload, 0, SIG_JFIF) && payload.length >= 12) {
      const patched = new Uint8Array(payload)
      const pv = new DataView(patched.buffer)
      patched[7] = 1 // 单位：点/英寸
      pv.setUint16(8, dpi, false)
      pv.setUint16(10, dpi, false)
      chunks.push(buildSegment(0xe0, patched))
      hasJfif = true
      insertAfterIndex = chunks.length
    } else if (m === 0xe1 && matchSig(payload, 0, SIG_EXIF)) {
      const tiff = payload.subarray(SIG_EXIF.length)
      const patchedTiff = patchTiffDpi(tiff, dpi)
      if (patchedTiff && patchedTiff.length + SIG_EXIF.length + 2 <= 65535) {
        chunks.push(buildExifSegment(patchedTiff))
        hasExif = true
      } else {
        chunks.push(bytes.subarray(pos, segEnd))
        hasExif = true
      }
    } else if (m === 0xe1 && matchSig(payload, 0, SIG_XMP)) {
      const xmpText = decodeUtf8(payload.subarray(SIG_XMP.length))
      const { text: nextXmp, changed } = patchXmpDpiText(xmpText, dpi)
      if (changed) {
        const nextBytes = encodeUtf8(nextXmp)
        if (nextBytes.length + SIG_XMP.length + 2 <= 65535) {
          const nextPayload = new Uint8Array(SIG_XMP.length + nextBytes.length)
          nextPayload.set(SIG_XMP, 0)
          nextPayload.set(nextBytes, SIG_XMP.length)
          chunks.push(buildSegment(0xe1, nextPayload))
        } else {
          chunks.push(bytes.subarray(pos, segEnd))
        }
      } else {
        chunks.push(bytes.subarray(pos, segEnd))
      }
    } else if (m === 0xed && matchSig(payload, 0, SIG_PS)) {
      const patchedPs = patchPhotoshopIrbDpi(payload, dpi)
      chunks.push(patchedPs ? buildSegment(0xed, patchedPs) : bytes.subarray(pos, segEnd))
    } else {
      chunks.push(bytes.subarray(pos, segEnd))
    }

    pos = segEnd
  }

  // 尾部压缩图像数据（SOS 到文件末尾）原样拷贝
  if (pos < bytes.length) {
    chunks.push(bytes.subarray(pos))
  }

  // 补齐缺失的 JFIF APP0 与 EXIF APP1（按标准顺序位于 SOI 之后）
  const toInsert: Uint8Array[] = []
  if (!hasJfif) toInsert.push(buildJfifSegment(dpi))
  if (!hasExif) toInsert.push(buildExifSegment(buildMinimalTiffExif(dpi)))
  if (toInsert.length > 0) {
    const at = hasJfif ? insertAfterIndex : 1
    chunks.splice(at, 0, ...toInsert)
  }

  let total = 0
  for (const c of chunks) total += c.length
  const out = new Uint8Array(total)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.length
  }
  return out
}

/** 回读 JPEG 的 DPI（按专业软件优先级：Photoshop APP13 → EXIF APP1 → XMP → JFIF APP0） */
export function readJpegDpi(bytes: Uint8Array): number | null {
  if (!isJpeg(bytes)) return null
  let pos = 2
  let psDpi: number | null = null
  let exifDpi: number | null = null
  let xmpDpi: number | null = null
  let jfifDpi: number | null = null

  while (pos + 4 <= bytes.length && bytes[pos] === 0xff) {
    while (pos + 1 < bytes.length && bytes[pos + 1] === 0xff) pos++
    if (pos + 2 > bytes.length) break
    const m = bytes[pos + 1]
    if (m === 0xda || m === 0xd9) break
    if (m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
      pos += 2
      continue
    }
    if (pos + 4 > bytes.length) break
    const len = (bytes[pos + 2] << 8) | bytes[pos + 3]
    const segEnd = pos + 2 + len
    if (len < 2 || segEnd > bytes.length) break

    const payload = bytes.subarray(pos + 4, segEnd)
    if (m === 0xed && matchSig(payload, 0, SIG_PS) && psDpi === null) {
      psDpi = readPhotoshopIrbDpi(payload)
    } else if (m === 0xe1 && matchSig(payload, 0, SIG_EXIF) && exifDpi === null) {
      exifDpi = readTiffDpi(payload.subarray(SIG_EXIF.length))
    } else if (m === 0xe1 && matchSig(payload, 0, SIG_XMP) && xmpDpi === null) {
      xmpDpi = readXmpDpi(decodeUtf8(payload.subarray(SIG_XMP.length)))
    } else if (m === 0xe0 && matchSig(payload, 0, SIG_JFIF) && payload.length >= 12 && jfifDpi === null) {
      const unit = payload[7]
      const view = new DataView(payload.buffer, payload.byteOffset, payload.byteLength)
      const xd = view.getUint16(8, false)
      if (xd > 0) {
        if (unit === 1) jfifDpi = xd
        else if (unit === 2) jfifDpi = xd * 2.54
      }
    }

    pos = segEnd
  }

  return psDpi ?? exifDpi ?? xmpDpi ?? jfifDpi
}
