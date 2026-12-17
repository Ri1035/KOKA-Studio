import { describe, expect, it } from 'vitest'
import { crc32 } from '../modules/photo/core/crc32'
import { buildMinimalTiffExif, readTiffDpi, readXmpDpi } from '../modules/photo/core/dpi-meta'
import { dpiToPngPpu, isPng, patchPngDpi, readPngDpi } from '../modules/photo/core/dpi-png'

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

function makeChunk(type: string, data: Uint8Array | number[]): number[] {
  const typeBytes = [...type].map((c) => c.charCodeAt(0))
  const dataArr = Array.from(data)
  const len = dataArr.length
  const crc = crc32(new Uint8Array([...typeBytes, ...dataArr]))
  return [
    (len >>> 24) & 0xff, (len >>> 16) & 0xff, (len >>> 8) & 0xff, len & 0xff,
    ...typeBytes,
    ...dataArr,
    (crc >>> 24) & 0xff, (crc >>> 16) & 0xff, (crc >>> 8) & 0xff, crc & 0xff,
  ]
}

function makePhysData(ppu: number): number[] {
  return [
    (ppu >>> 24) & 0xff, (ppu >>> 16) & 0xff, (ppu >>> 8) & 0xff, ppu & 0xff,
    (ppu >>> 24) & 0xff, (ppu >>> 16) & 0xff, (ppu >>> 8) & 0xff, ppu & 0xff,
    1,
  ]
}

/** 构造最小 PNG：签名 + IHDR(13B) + 可选元数据 + IDAT(1B) + 可选尾部块 + IEND */
function makeMinimalPng(opts?: {
  withPhys?: boolean
  physPpu?: number
  extraBeforeIdat?: number[][]
  extraAfterIdat?: number[][]
}): Uint8Array {
  const ihdr = makeChunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 2, 0, 0, 0])
  const parts: number[][] = [PNG_SIG, ihdr]
  if (opts?.withPhys) {
    parts.push(makeChunk('pHYs', makePhysData(opts.physPpu ?? 2835)))
  }
  if (opts?.extraBeforeIdat) parts.push(...opts.extraBeforeIdat)
  parts.push(makeChunk('IDAT', [0x00]))
  if (opts?.extraAfterIdat) parts.push(...opts.extraAfterIdat)
  parts.push(makeChunk('IEND', []))
  return new Uint8Array(parts.flat())
}

function findChunks(bytes: Uint8Array, target: string): Uint8Array[] {
  const out: Uint8Array[] = []
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let off = 8
  while (off + 12 <= bytes.length) {
    const len = v.getUint32(off, false)
    const t = String.fromCharCode(bytes[off + 4], bytes[off + 5], bytes[off + 6], bytes[off + 7])
    if (t === target) out.push(bytes.subarray(off + 8, off + 8 + len))
    off += 12 + len
  }
  return out
}

describe('crc32', () => {
  it('已知测试向量：IEND 块 CRC = 0xAE426082', () => {
    expect(crc32(new Uint8Array([0x49, 0x45, 0x4e, 0x44]))).toBe(0xae426082)
  })
})

describe('patchPngDpi', () => {
  it('无 pHYs 时在 IHDR 后插入，回读正确', () => {
    const png = makeMinimalPng()
    const out = patchPngDpi(png, 300)
    expect(out.length).toBe(png.length + 21)
    expect(readPngDpi(out)).toBeCloseTo(300, 0)
    const text = Array.from(out).map((b) => String.fromCharCode(b)).join('')
    expect(text.indexOf('pHYs')).toBeLessThan(text.indexOf('IDAT'))
  })

  it('已有 pHYs 时原地覆写，长度不变', () => {
    const png = makeMinimalPng({ withPhys: true, physPpu: 2835 })
    const out = patchPngDpi(png, 150)
    expect(out.length).toBe(png.length)
    expect(readPngDpi(out)).toBeCloseTo(150, 0)
  })

  it('拒绝非 PNG 输入', () => {
    expect(() => patchPngDpi(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), 300)).toThrow()
    expect(isPng(makeMinimalPng())).toBe(true)
  })

  it('Math.ceil 换算保证 floor 与 round 均严格等于目标 DPI（含 300/800/801/1440）', () => {
    for (const targetDpi of [72, 96, 150, 300, 600, 800, 801, 1440, 2400]) {
      const ppu = dpiToPngPpu(targetDpi)
      const back = ppu * 0.0254
      expect(Math.floor(back)).toBe(targetDpi)
      expect(Math.round(back)).toBe(targetDpi)
      const out = patchPngDpi(makeMinimalPng(), targetDpi)
      const read = readPngDpi(out)!
      expect(Math.floor(read)).toBe(targetDpi)
      expect(Math.round(read)).toBe(targetDpi)
    }
  })

  it('同步更新 PNG 内的 eXIf 块与 iTXt XMP 块（防止 PS/CorelDRAW 仍读旧 DPI）', () => {
    const xmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:tiff="http://ns.adobe.com/tiff/1.0/"><tiff:XResolution>800/1</tiff:XResolution><tiff:YResolution>800/1</tiff:YResolution><tiff:ResolutionUnit>2</tiff:ResolutionUnit></rdf:Description></rdf:RDF></x:xmpmeta>`
    const itxtPayload = new TextEncoder().encode(`XML:com.adobe.xmp\0\0\0\0\0${xmp}`)
    const png = makeMinimalPng({
      withPhys: true,
      physPpu: dpiToPngPpu(800),
      extraBeforeIdat: [
        makeChunk('eXIf', buildMinimalTiffExif(800)),
        makeChunk('iTXt', itxtPayload),
      ],
    })

    const out = patchPngDpi(png, 801)
    expect(Math.floor(readPngDpi(out)!)).toBe(801)

    const exifChunks = findChunks(out, 'eXIf')
    expect(exifChunks.length).toBe(1)
    expect(readTiffDpi(exifChunks[0])).toBe(801)

    const itxtChunks = findChunks(out, 'iTXt')
    expect(itxtChunks.length).toBe(1)
    expect(readXmpDpi(new TextDecoder().decode(itxtChunks[0]))).toBe(801)
  })

  it('自动清理 IDAT 之后的非标准残余 pHYs 块，保证仅保留唯一合法 pHYs', () => {
    const png = makeMinimalPng({
      withPhys: false,
      extraAfterIdat: [makeChunk('pHYs', makePhysData(dpiToPngPpu(72)))],
    })
    const out = patchPngDpi(png, 1440)
    expect(findChunks(out, 'pHYs').length).toBe(1)
    expect(Math.floor(readPngDpi(out)!)).toBe(1440)
  })
})
