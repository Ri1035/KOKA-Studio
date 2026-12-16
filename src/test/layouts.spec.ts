import { describe, expect, it } from 'vitest'
import { OFFICIAL_LAYOUTS } from '../modules/collage/lib/official-layouts'

describe('拼图官方布局矩阵校验', () => {
  it('全部 1~16 张布局均为合法连续矩形矩阵', () => {
    let total = 0
    for (const [countStr, matrices] of Object.entries(OFFICIAL_LAYOUTS)) {
      const count = Number(countStr)
      for (const matrix of matrices) {
        total++
        const colCount = matrix.reduce((max, row) => Math.max(max, row.length), 0)
        expect(colCount).toBeGreaterThan(0)
        for (const row of matrix) {
          expect(row.length).toBe(colCount)
        }

        const boxes = new Map<number, { r0: number; r1: number; c0: number; c1: number; n: number }>()
        matrix.forEach((row, r) => {
          row.forEach((num, c) => {
            expect(Number.isInteger(num) && num >= 1).toBe(true)
            const box = boxes.get(num)
            if (!box) {
              boxes.set(num, { r0: r, r1: r, c0: c, c1: c, n: 1 })
            } else {
              box.r0 = Math.min(box.r0, r)
              box.r1 = Math.max(box.r1, r)
              box.c0 = Math.min(box.c0, c)
              box.c1 = Math.max(box.c1, c)
              box.n++
            }
          })
        })

        for (const box of boxes.values()) {
          expect(box.n).toBe((box.r1 - box.r0 + 1) * (box.c1 - box.c0 + 1))
        }

        const nums = [...boxes.keys()].sort((a, b) => a - b)
        nums.forEach((num, idx) => expect(num).toBe(idx + 1))
        expect(boxes.size).toBe(count)
      }
    }
    expect(total).toBe(207)
  })
})
