/**
 * 图像 DPI 二进制元数据工具（纯字节操作，零重编码，兼容 PNG eXIf/XMP 与 JPEG EXIF/XMP/APP13）。
 *
 * 解决常见专业软件（Photoshop / CorelDRAW / Illustrator / Windows WIC / 印刷 RIP）
 * 读取分辨率优先级不一致导致的“修改 DPI 无效”问题：
 * - TIFF EXIF (IFD0): 0x011A XResolution, 0x011B YResolution, 0x0128 ResolutionUnit (=2 英寸)
 * - XMP XML: tiff:XResolution, tiff:YResolution, tiff:ResolutionUnit
 * - Photoshop IRB (APP13 8BIM 0x03ED): ResolutionInfo 16.16 定点分辨率
 */

const TAG_X_RES = 0x011a
const TAG_Y_RES = 0x011b
const TAG_RES_UNIT = 0x0128
const TYPE_SHORT = 3
const TYPE_RATIONAL = 5

const utf8Decoder = new TextDecoder('utf-8')
const utf8Encoder = new TextEncoder()

/** 构造标准最小 Little-Endian TIFF EXIF 载荷（仅含 X/Y 分辨率与单位=英寸） */
export function buildMinimalTiffExif(dpi: number): Uint8Array {
  // Header(8) + count(2) + 3*entry(36) + nextIFD(4) + 2*rational(16) = 66 字节
  const out = new Uint8Array(66)
  const v = new DataView(out.buffer)
  out[0] = 0x49 // 'I'
  out[1] = 0x49 // 'I'
  v.setUint16(2, 42, true)
  v.setUint32(4, 8, true) // IFD0 offset

  v.setUint16(8, 3, true) // 3 个条目（按 Tag 升序）
  const valOff = 50

  // 0x011A XResolution (RATIONAL, count=1)
  v.setUint16(10, TAG_X_RES, true)
  v.setUint16(12, TYPE_RATIONAL, true)
  v.setUint32(14, 1, true)
  v.setUint32(18, valOff, true)

  // 0x011B YResolution (RATIONAL, count=1)
  v.setUint16(22, TAG_Y_RES, true)
  v.setUint16(24, TYPE_RATIONAL, true)
  v.setUint32(26, 1, true)
  v.setUint32(30, valOff + 8, true)

  // 0x0128 ResolutionUnit (SHORT, count=1, value=2 inches)
  v.setUint16(34, TAG_RES_UNIT, true)
  v.setUint16(36, TYPE_SHORT, true)
  v.setUint32(38, 1, true)
  v.setUint16(42, 2, true)

  v.setUint32(46, 0, true) // next IFD = 0

  // RATIONAL values
  v.setUint32(valOff, dpi, true)
  v.setUint32(valOff + 4, 1, true)
  v.setUint32(valOff + 8, dpi, true)
  v.setUint32(valOff + 12, 1, true)
  return out
}

interface TiffHeaderInfo {
  little: boolean
  ifd0: number
  count: number
}

function parseTiffHeader(tiff: Uint8Array): TiffHeaderInfo | null {
  if (tiff.length < 14) return null
  let little: boolean
  if (tiff[0] === 0x49 && tiff[1] === 0x49) little = true
  else if (tiff[0] === 0x4d && tiff[1] === 0x4d) little = false
  else return null

  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)
  if (v.getUint16(2, little) !== 42) return null
  const ifd0 = v.getUint32(4, little)
  if (ifd0 < 8 || ifd0 + 2 > tiff.length) return null
  const count = v.getUint16(ifd0, little)
  if (ifd0 + 2 + count * 12 + 4 > tiff.length) return null
  return { little, ifd0, count }
}

/** 从 TIFF 载荷（JPEG EXIF APP1 或 PNG eXIf）读取 DPI */
export function readTiffDpi(tiff: Uint8Array): number | null {
  const hdr = parseTiffHeader(tiff)
  if (!hdr) return null
  const { little, ifd0, count } = hdr
  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)

  let xRes: number | null = null
  let unit = 2 // TIFF 默认单位为英寸

  for (let i = 0; i < count; i++) {
    const pos = ifd0 + 2 + i * 12
    const tag = v.getUint16(pos, little)
    const type = v.getUint16(pos + 2, little)
    const cnt = v.getUint32(pos + 4, little)

    if (tag === TAG_X_RES && type === TYPE_RATIONAL && cnt >= 1) {
      const valOff = v.getUint32(pos + 8, little)
      if (valOff + 8 <= tiff.length) {
        const num = v.getUint32(valOff, little)
        const den = v.getUint32(valOff + 4, little)
        if (den > 0 && num > 0) xRes = num / den
      }
    } else if (tag === TAG_RES_UNIT && type === TYPE_SHORT && cnt >= 1) {
      unit = v.getUint16(pos + 8, little)
    }
  }

  if (xRes === null) return null
  if (unit === 3) return xRes * 2.54 // 像素/厘米 → DPI
  if (unit === 2) return xRes
  return null
}

/**
 * 无损修改 TIFF 载荷的 XResolution / YResolution / ResolutionUnit（设为英寸）。
 * - 优先原地覆写（不移动任何字节，100% 保护相机 MakerNotes / GPS / SubIFD 偏移）；
 * - 若原 IFD0 缺少上述标签，则在 TIFF 尾部追加新 IFD0 并改写头指针（原有偏移同样零破坏）。
 */
export function patchTiffDpi(tiff: Uint8Array, dpi: number): Uint8Array | null {
  const hdr = parseTiffHeader(tiff)
  if (!hdr) return null
  const { little, ifd0, count } = hdr
  const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength)

  let xValOff = -1
  let yValOff = -1
  let unitEntryPos = -1

  for (let i = 0; i < count; i++) {
    const pos = ifd0 + 2 + i * 12
    const tag = v.getUint16(pos, little)
    const type = v.getUint16(pos + 2, little)
    const cnt = v.getUint32(pos + 4, little)

    if (tag === TAG_X_RES && type === TYPE_RATIONAL && cnt >= 1) {
      const off = v.getUint32(pos + 8, little)
      if (off + 8 <= tiff.length) xValOff = off
    } else if (tag === TAG_Y_RES && type === TYPE_RATIONAL && cnt >= 1) {
      const off = v.getUint32(pos + 8, little)
      if (off + 8 <= tiff.length) yValOff = off
    } else if (tag === TAG_RES_UNIT && type === TYPE_SHORT && cnt >= 1) {
      unitEntryPos = pos
    }
  }

  // 快路径：三项标签齐全，原地覆写（零偏移变动）
  if (xValOff >= 0 && yValOff >= 0 && unitEntryPos >= 0) {
    const out = new Uint8Array(tiff)
    const ov = new DataView(out.buffer)
    ov.setUint32(xValOff, dpi, little)
    ov.setUint32(xValOff + 4, 1, little)
    ov.setUint32(yValOff, dpi, little)
    ov.setUint32(yValOff + 4, 1, little)
    ov.setUint16(unitEntryPos + 8, 2, little)
    ov.setUint16(unitEntryPos + 10, 0, little)
    return out
  }

  // 追加路径：保留原 TIFF 全部字节（保护所有 SubIFD/MakerNote 指针），在末尾构造新 IFD0
  interface RawEntry {
    tag: number
    raw: Uint8Array
  }
  const entries: RawEntry[] = []
  for (let i = 0; i < count; i++) {
    const pos = ifd0 + 2 + i * 12
    const tag = v.getUint16(pos, little)
    if (tag === TAG_X_RES || tag === TAG_Y_RES || tag === TAG_RES_UNIT) continue
    entries.push({ tag, raw: tiff.slice(pos, pos + 12) })
  }
  const nextIfd = v.getUint32(ifd0 + 2 + count * 12, little)

  // 偶数字节对齐
  const pad = tiff.length & 1
  const newIfdOff = tiff.length + pad
  const newCount = entries.length + 3
  const valOff = newIfdOff + 2 + newCount * 12 + 4

  const makeEntry = (tag: number, type: number, cnt: number, valOrOff: number, isShortInline = false): RawEntry => {
    const b = new Uint8Array(12)
    const ev = new DataView(b.buffer)
    ev.setUint16(0, tag, little)
    ev.setUint16(2, type, little)
    ev.setUint32(4, cnt, little)
    if (isShortInline) ev.setUint16(8, valOrOff, little)
    else ev.setUint32(8, valOrOff, little)
    return { tag, raw: b }
  }

  entries.push(makeEntry(TAG_X_RES, TYPE_RATIONAL, 1, valOff))
  entries.push(makeEntry(TAG_Y_RES, TYPE_RATIONAL, 1, valOff + 8))
  entries.push(makeEntry(TAG_RES_UNIT, TYPE_SHORT, 1, 2, true))
  entries.sort((a, b) => a.tag - b.tag)

  const out = new Uint8Array(valOff + 16)
  out.set(tiff, 0)
  const ov = new DataView(out.buffer)
  ov.setUint32(4, newIfdOff, little)
  ov.setUint16(newIfdOff, newCount, little)
  for (let i = 0; i < entries.length; i++) {
    out.set(entries[i].raw, newIfdOff + 2 + i * 12)
  }
  ov.setUint32(newIfdOff + 2 + newCount * 12, nextIfd, little)
  ov.setUint32(valOff, dpi, little)
  ov.setUint32(valOff + 4, 1, little)
  ov.setUint32(valOff + 8, dpi, little)
  ov.setUint32(valOff + 12, 1, little)
  return out
}

/** 读取 XMP XML 字符串中的分辨率（支持元素与属性两种写法） */
export function readXmpDpi(xmpText: string): number | null {
  const mVal =
    xmpText.match(/<tiff:XResolution>\s*(\d+(?:\.\d+)?)(?:\s*\/\s*(\d+(?:\.\d+)?))?\s*<\/tiff:XResolution>/i) ||
    xmpText.match(/\btiff:XResolution="(\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?"/i)
  if (!mVal) return null
  const num = Number(mVal[1])
  const den = mVal[2] ? Number(mVal[2]) : 1
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0 || num <= 0) return null
  const mUnit =
    xmpText.match(/<tiff:ResolutionUnit>\s*(\d+)\s*<\/tiff:ResolutionUnit>/i) ||
    xmpText.match(/\btiff:ResolutionUnit="(\d+)"/i)
  const unit = mUnit ? Number(mUnit[1]) : 2
  const res = num / den
  if (unit === 3) return res * 2.54
  if (unit === 2) return res
  return null
}

/** 同步更新 XMP XML 字符串中的分辨率标签（仅在已含分辨率字段时修改） */
export function patchXmpDpiText(xmpText: string, dpi: number): { text: string; changed: boolean } {
  if (!/tiff:(XResolution|YResolution|ResolutionUnit)/i.test(xmpText)) {
    return { text: xmpText, changed: false }
  }
  let next = xmpText
  next = next.replace(
    /(<tiff:XResolution>)[^<]*(<\/tiff:XResolution>)/gi,
    `$1${dpi}/1$2`,
  )
  next = next.replace(
    /(<tiff:YResolution>)[^<]*(<\/tiff:YResolution>)/gi,
    `$1${dpi}/1$2`,
  )
  next = next.replace(
    /(<tiff:ResolutionUnit>)[^<]*(<\/tiff:ResolutionUnit>)/gi,
    `$12$2`,
  )
  next = next.replace(/(\btiff:XResolution=")[^"]*(")/gi, `$1${dpi}/1$2`)
  next = next.replace(/(\btiff:YResolution=")[^"]*(")/gi, `$1${dpi}/1$2`)
  next = next.replace(/(\btiff:ResolutionUnit=")[^"]*(")/gi, `$12$2`)
  return { text: next, changed: next !== xmpText }
}

export function decodeUtf8(bytes: Uint8Array): string {
  return utf8Decoder.decode(bytes)
}

export function encodeUtf8(text: string): Uint8Array {
  return utf8Encoder.encode(text)
}
