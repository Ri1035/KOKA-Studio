import { describe, expect, it } from 'vitest'
import piexif from 'piexifjs'
import { patchJpegDpi, readJpegDpi } from '../modules/photo/core/dpi-jpeg'
import { readTiffDpi, readXmpDpi } from '../modules/photo/core/dpi-meta'
import { processDpiTask } from '../modules/photo/core/dpiFast'

/** 最小 JPEG：SOI + JFIF APP0(单位0/密度1) + EOI */
function makeJpegWithJfif(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xd9,
  ])
}

/** 最小 JPEG：SOI + EOI（无 APP0、无 EXIF） */
function makeJpegBare(): Uint8Array {
  return new Uint8Array([0xff, 0xd8, 0xff, 0xd9])
}

/** 带 SOS 的最小 JPEG */
function makeJpegWithSos(): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x02, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00,
    0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
    0x11, 0x22, 0x33, 0x44,
    0xff, 0xd9,
  ])
}

/** 构造含 Photoshop APP13 (8BIM 0x03ED ResolutionInfo) 与 XMP APP1 的 JPEG */
function makePhotoshopJpeg(dpi: number): Uint8Array {
  // APP13 payload: 'Photoshop 3.0\0' + '8BIM' + 0x03ED + nameLen=0 + pad=0 + size=16 + ResolutionInfo(16B)
  const psHeader = Array.from('Photoshop 3.0\0', (c) => c.charCodeAt(0))
  const irb = new Uint8Array(psHeader.length + 12 + 16)
  irb.set(psHeader, 0)
  const o = psHeader.length
  irb.set([0x38, 0x42, 0x49, 0x4d], o) // '8BIM'
  const iv = new DataView(irb.buffer)
  iv.setUint16(o + 4, 0x03ed, false)
  irb[o + 6] = 0
  irb[o + 7] = 0
  iv.setUint32(o + 8, 16, false)
  iv.setUint32(o + 12, (dpi * 65536) >>> 0, false)
  iv.setUint16(o + 16, 1, false)
  iv.setUint16(o + 18, 2, false)
  iv.setUint32(o + 20, (dpi * 65536) >>> 0, false)
  iv.setUint16(o + 24, 1, false)
  iv.setUint16(o + 26, 2, false)

  const app13 = new Uint8Array(4 + irb.length)
  app13[0] = 0xff
  app13[1] = 0xed
  app13[2] = ((irb.length + 2) >>> 8) & 0xff
  app13[3] = (irb.length + 2) & 0xff
  app13.set(irb, 4)

  const xmpSig = Array.from('http://ns.adobe.com/xap/1.0/\0', (c) => c.charCodeAt(0))
  const xmpBody = new TextEncoder().encode(
    `<x:xmpmeta><rdf:Description tiff:XResolution="${dpi}/1" tiff:YResolution="${dpi}/1" tiff:ResolutionUnit="2"/></x:xmpmeta>`,
  )
  const app1Xmp = new Uint8Array(4 + xmpSig.length + xmpBody.length)
  const xLen = xmpSig.length + xmpBody.length + 2
  app1Xmp[0] = 0xff
  app1Xmp[1] = 0xe1
  app1Xmp[2] = (xLen >>> 8) & 0xff
  app1Xmp[3] = xLen & 0xff
  app1Xmp.set(xmpSig, 4)
  app1Xmp.set(xmpBody, 4 + xmpSig.length)

  const sosTail = new Uint8Array([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x11, 0x22, 0xff, 0xd9])
  const out = new Uint8Array(2 + app13.length + app1Xmp.length + sosTail.length)
  out[0] = 0xff
  out[1] = 0xd8
  out.set(app13, 2)
  out.set(app1Xmp, 2 + app13.length)
  out.set(sosTail, 2 + app13.length + app1Xmp.length)
  return out
}

function toBin(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => String.fromCharCode(b)).join('')
}

function toBytes(s: string): Uint8Array {
  return new Uint8Array([...s].map((c) => c.charCodeAt(0) & 0xff))
}

describe('patchJpegDpi', () => {
  it('有 JFIF APP0：覆写 JFIF 并自动补齐标准 EXIF APP1', () => {
    const out = patchJpegDpi(makeJpegWithJfif(), 300)
    expect(out[13]).toBe(1) // JFIF unit = inch
    expect(readJpegDpi(out)).toBe(300)
    // 验证确实包含 EXIF 段且 XResolution = 300
    const exifIdx = toBin(out).indexOf('Exif\0\0')
    expect(exifIdx).toBeGreaterThan(0)
    expect(readTiffDpi(out.subarray(exifIdx + 6))).toBe(300)
  })

  it('无 APP0：SOI 后插入 JFIF APP0 与 EXIF APP1', () => {
    const bare = makeJpegBare()
    const out = patchJpegDpi(bare, 96)
    expect(out[2]).toBe(0xff)
    expect(out[3]).toBe(0xe0)
    expect(readJpegDpi(out)).toBe(96)
  })

  it('含 EXIF（Big-Endian / Little-Endian）：二进制原地同步修改不破坏其他标签', () => {
    const base = toBin(makeJpegWithSos())
    const exifBytes = piexif.dump({
      '0th': {
        [piexif.ImageIFD.Make]: 'KOKA',
        [piexif.ImageIFD.XResolution]: [72, 1],
      },
    })
    const withExif = toBytes(piexif.insert(exifBytes, base))

    const out = patchJpegDpi(withExif, 801)
    const exifObj = piexif.load(toBin(out))
    expect(exifObj['0th']?.[piexif.ImageIFD.Make]).toBe('KOKA')
    expect(exifObj['0th']?.[piexif.ImageIFD.XResolution]).toEqual([801, 1])
    expect(exifObj['0th']?.[piexif.ImageIFD.YResolution]).toEqual([801, 1])
    expect(exifObj['0th']?.[piexif.ImageIFD.ResolutionUnit]).toBe(2)
    expect(readJpegDpi(out)).toBe(801)
  })

  it('含 Photoshop APP13 (8BIM 0x03ED) 与 XMP APP1：四处元数据同步更新', () => {
    const psJpg = makePhotoshopJpeg(800)
    expect(readJpegDpi(psJpg)).toBe(800)

    const out = patchJpegDpi(psJpg, 1440)
    expect(readJpegDpi(out)).toBe(1440)
    // 验证 XMP 同步更新
    const xmpStart = toBin(out).indexOf('http://ns.adobe.com/xap/1.0/\0')
    expect(xmpStart).toBeGreaterThan(0)
    expect(readXmpDpi(new TextDecoder().decode(out.subarray(xmpStart + 29, xmpStart + 260)))).toBe(1440)
  })

  it('拒绝非 JPEG 输入', () => {
    expect(() => patchJpegDpi(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 300)).toThrow()
  })

  it('processDpiTask 快路径支持魔数识别（改错扩展名也能正确修改 DPI）', () => {
    const src = patchJpegDpi(makeJpegWithJfif(), 72)
    // 真实 JPEG 内容但文件名为误改的 fake.png
    const res = processDpiTask(src.buffer as ArrayBuffer, 'fake.png', 'image/png', 1440)
    expect(res.meta.format).toBe('jpeg')
    expect(res.meta.originalDpi).toBe(72)
    expect(res.meta.dpi).toBe(1440)
    expect(readJpegDpi(new Uint8Array(res.buffer))).toBe(1440)
  })
})
