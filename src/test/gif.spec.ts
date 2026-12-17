import { describe, expect, it, vi } from 'vitest'

// 模拟 gifsicle-wasm-browser：lossy 越大输出体积越小（与真实 gifsicle 行为一致）
vi.mock('gifsicle-wasm-browser', () => ({
  default: {
    run: async ({ command }: { command: string[] }) => {
      const cmd = command[0] ?? ''
      const mLossy = cmd.match(/--lossy=(\d+)/)
      const mScale = cmd.match(/--scale\s+([\d.]+)/)
      const lossy = mLossy ? Number(mLossy[1]) : 80
      const scale = mScale ? Number(mScale[1]) : 1
      // 线性递减体积模型：lossy=20 -> 1000B, lossy=100 -> 600B, lossy=200 -> 100B
      const size = Math.max(50, Math.round((1100 - lossy * 5) * scale * scale))
      return [new File([new Uint8Array(size)], 'out.gif', { type: 'image/gif' })]
    },
  },
}))

import { compressGifToTarget } from '../modules/photo/core/gif'

describe('compressGifToTarget 二分方向校验', () => {
  it('目标 650B 时应收敛到满足 <=650B 且尽量低 lossy（更高画质）的结果', async () => {
    const input = new Uint8Array(1200)
    const res = await compressGifToTarget(input, 650)
    expect(res.reached).toBe(true)
    expect(res.data.byteLength).toBeLessThanOrEqual(650)
    // lossy=90 -> 650B；若二分方向写反则会压到 lossy=200 -> 100B
    expect(res.data.byteLength).toBeGreaterThanOrEqual(550)
  })
})
