import { describe, expect, it } from 'vitest'
import { inpaintRegion, maskFromRects } from '../modules/eraser/core/inpaint'

describe('maskFromRects & PatchMatch 无损边界', () => {
  it('maskFromRects 正确限制在画布范围内并执行外扩', () => {
    const mask = maskFromRects(10, 10, [{ x: 3, y: 3, w: 2, h: 2 }], { grow: 1 })
    // 选框 3..5 -> 外扩1 -> 2..6
    expect(mask[2 * 10 + 2]).toBe(1)
    expect(mask[6 * 10 + 6]).toBe(1)
    expect(mask[0]).toBe(0)
    expect(mask[9 * 10 + 9]).toBe(0)
  })

  it('inpaintRegion 严格保持选区外像素逐字节零差异', () => {
    const w = 32
    const h = 32
    const src = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        src[i] = (x * 7 + y * 3) & 255
        src[i + 1] = (y * 9) & 255
        src[i + 2] = 120
        src[i + 3] = 255
      }
    }
    // 框选中间 12..18 区域，写入明显异常像素
    for (let y = 12; y <= 18; y++) {
      for (let x = 12; x <= 18; x++) {
        const i = (y * w + x) * 4
        src[i] = 255
        src[i + 1] = 0
        src[i + 2] = 255
      }
    }

    const rect = { x: 12, y: 12, w: 6, h: 6 }
    const grow = 1
    const mask = maskFromRects(w, h, [rect], { grow })
    const out = inpaintRegion(src, w, h, [rect], { grow, quality: 'fast' })

    let changedInside = 0
    for (let p = 0; p < w * h; p++) {
      const i = p * 4
      if (mask[p] === 0) {
        expect(out[i]).toBe(src[i])
        expect(out[i + 1]).toBe(src[i + 1])
        expect(out[i + 2]).toBe(src[i + 2])
        expect(out[i + 3]).toBe(src[i + 3])
      } else if (out[i] !== src[i] || out[i + 1] !== src[i + 1] || out[i + 2] !== src[i + 2]) {
        changedInside += 1
      }
    }
    expect(changedInside).toBeGreaterThan(0)
  })
})
