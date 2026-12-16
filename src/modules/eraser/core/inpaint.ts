import type { EraserProgressCb, EraserRect } from '../types'

/** 可分离最大值滤波（膨胀） */
function dilate(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return mask.slice()
  const tmp = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      let v = 0
      const x0 = Math.max(0, x - r)
      const x1 = Math.min(w - 1, x + r)
      for (let xx = x0; xx <= x1; xx++) {
        if (mask[row + xx]) {
          v = 1
          break
        }
      }
      tmp[row + x] = v
    }
  }
  const out = new Uint8Array(w * h)
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let v = 0
      const y0 = Math.max(0, y - r)
      const y1 = Math.min(h - 1, y + r)
      for (let yy = y0; yy <= y1; yy++) {
        if (tmp[yy * w + x]) {
          v = 1
          break
        }
      }
      out[y * w + x] = v
    }
  }
  return out
}

function toRGB(data: Uint8ClampedArray, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h * 3)
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    out[i * 3] = data[j]
    out[i * 3 + 1] = data[j + 1]
    out[i * 3 + 2] = data[j + 2]
  }
  return out
}

function downsample(img: Float32Array, mask: Uint8Array, w: number, h: number) {
  const w2 = Math.max(1, w >> 1)
  const h2 = Math.max(1, h >> 1)
  const o = new Float32Array(w2 * h2 * 3)
  const m = new Uint8Array(w2 * h2)
  for (let y = 0; y < h2; y++) {
    for (let x = 0; x < w2; x++) {
      const sx = x * 2
      const sy = y * 2
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      let any = 0
      for (let dy = 0; dy < 2; dy++) {
        const yy = Math.min(h - 1, sy + dy)
        for (let dx = 0; dx < 2; dx++) {
          const xx = Math.min(w - 1, sx + dx)
          const si = (yy * w + xx) * 3
          r += img[si]
          g += img[si + 1]
          b += img[si + 2]
          n++
          if (mask[yy * w + xx]) any = 1
        }
      }
      const di = (y * w2 + x) * 3
      o[di] = r / n
      o[di + 1] = g / n
      o[di + 2] = b / n
      m[y * w2 + x] = any
    }
  }
  return { img: o, mask: m, w: w2, h: h2 }
}

function upsample(img: Float32Array, w: number, h: number, w2: number, h2: number): Float32Array {
  const o = new Float32Array(w2 * h2 * 3)
  const sx = w / w2
  const sy = h / h2
  for (let y = 0; y < h2; y++) {
    const fy = Math.min(h - 1, y * sy)
    const y0 = fy | 0
    const y1 = Math.min(h - 1, y0 + 1)
    const ty = fy - y0
    for (let x = 0; x < w2; x++) {
      const fx = Math.min(w - 1, x * sx)
      const x0 = fx | 0
      const x1 = Math.min(w - 1, x0 + 1)
      const tx = fx - x0
      const di = (y * w2 + x) * 3
      for (let c = 0; c < 3; c++) {
        const p00 = img[(y0 * w + x0) * 3 + c]
        const p10 = img[(y0 * w + x1) * 3 + c]
        const p01 = img[(y1 * w + x0) * 3 + c]
        const p11 = img[(y1 * w + x1) * 3 + c]
        o[di + c] = (p00 * (1 - tx) + p10 * tx) * (1 - ty) + (p01 * (1 - tx) + p11 * tx) * ty
      }
    }
  }
  return o
}

function seedFill(img: Float32Array, mask: Uint8Array, w: number, h: number): Float32Array {
  const out = Float32Array.from(img)
  const known = new Uint8Array(w * h)
  const queue: number[] = []
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) known[i] = 1
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (!mask[i]) continue
      if (
        (x > 0 && known[i - 1]) ||
        (x < w - 1 && known[i + 1]) ||
        (y > 0 && known[i - w]) ||
        (y < h - 1 && known[i + w])
      ) {
        queue.push(i)
      }
    }
  }
  let head = 0
  while (head < queue.length) {
    const i = queue[head++]
    if (known[i]) continue
    const x = i % w
    const y = (i / w) | 0
    let r = 0
    let g = 0
    let b = 0
    let n = 0
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy
      if (yy < 0 || yy >= h) continue
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx
        if (xx < 0 || xx >= w) continue
        const j = yy * w + xx
        if (!known[j]) continue
        r += out[j * 3]
        g += out[j * 3 + 1]
        b += out[j * 3 + 2]
        n++
      }
    }
    if (!n) continue
    out[i * 3] = r / n
    out[i * 3 + 1] = g / n
    out[i * 3 + 2] = b / n
    known[i] = 1
    if (x > 0 && !known[i - 1]) queue.push(i - 1)
    if (x < w - 1 && !known[i + 1]) queue.push(i + 1)
    if (y > 0 && !known[i - w]) queue.push(i - w)
    if (y < h - 1 && !known[i + w]) queue.push(i + w)
  }
  return out
}

function smoothHoleEdge(cur: Float32Array, mask: Uint8Array, w: number, h: number): void {
  const snap = Float32Array.from(cur)
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x
      if (!mask[i]) continue
      const isEdge = !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]
      if (!isEdge) continue
      let r = 0
      let g = 0
      let b = 0
      let n = 0
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = (y + dy) * w + (x + dx)
          r += snap[j * 3]
          g += snap[j * 3 + 1]
          b += snap[j * 3 + 2]
          n++
        }
      }
      cur[i * 3] = r / n
      cur[i * 3 + 1] = g / n
      cur[i * 3 + 2] = b / n
    }
  }
}

function patchMatchLevel(
  img: Float32Array,
  mask: Uint8Array,
  w: number,
  h: number,
  pr: number,
  iters: number,
  rnd: () => number,
): Float32Array {
  const cur = Float32Array.from(img)
  const srcValid = new Uint8Array(w * h)
  const blocked = dilate(mask, w, h, pr)
  for (let i = 0; i < w * h; i++) srcValid[i] = blocked[i] ? 0 : 1

  const holes: number[] = []
  for (let i = 0; i < w * h; i++) if (mask[i]) holes.push(i)
  if (!holes.length) return cur

  const srcList: number[] = []
  for (let y = pr; y < h - pr; y++) {
    for (let x = pr; x < w - pr; x++) {
      const i = y * w + x
      if (srcValid[i]) srcList.push(i)
    }
  }
  if (!srcList.length) return cur

  const nn = new Int32Array(w * h)
  for (const i of holes) nn[i] = srcList[(rnd() * srcList.length) | 0]
  const maxRadX = Math.max(1, (w / 2) | 0)
  const maxRadY = Math.max(1, (h / 2) | 0)
  const x0lim = pr
  const x1lim = w - 1 - pr
  const y0lim = pr
  const y1lim = h - 1 - pr

  const HEIGHT_KNOWN = 1
  const WEIGHT_HOLE = 0.15

  function dist(p: number, q: number): number {
    const px = p % w
    const py = (p / w) | 0
    const qx = q % w
    const qy = (q / w) | 0
    if (qx < x0lim || qx > x1lim || qy < y0lim || qy > y1lim) return Infinity
    let d = 0
    for (let dy = -pr; dy <= pr; dy++) {
      const rowT = (py + dy) * w
      const rowS = (qy + dy) * w
      for (let dx = -pr; dx <= pr; dx++) {
        const pi = rowT + (px + dx)
        const si = rowS + (qx + dx)
        const wgt = mask[pi] ? WEIGHT_HOLE : HEIGHT_KNOWN
        const i1 = pi * 3
        const i2 = si * 3
        const a = cur[i1] - img[i2]
        const b = cur[i1 + 1] - img[i2 + 1]
        const c = cur[i1 + 2] - img[i2 + 2]
        d += wgt * (a * a + b * b + c * c)
      }
    }
    return d
  }

  const bestDist = new Float32Array(w * h)

  for (let it = 0; it < iters; it++) {
    const forward = (it & 1) === 0
    const order = forward ? holes : holes.slice().reverse()

    for (const p of order) {
      const px = p % w
      const py = (p / w) | 0
      let best = nn[p]
      let bestD = dist(p, best)

      const nb = forward
        ? [px > x0lim ? p - 1 : -1, py > y0lim ? p - w : -1]
        : [px < x1lim ? p + 1 : -1, py < y1lim ? p + w : -1]
      for (const q0 of nb) {
        if (q0 < 0) continue
        const dx = (q0 % w) - px
        const dy = ((q0 / w) | 0) - py
        const cand = best + dx + dy * w
        if (cand < 0 || cand >= w * h) continue
        const d = dist(p, cand)
        if (d < bestD) {
          bestD = d
          best = cand
        }
      }

      let rx = maxRadX
      let ry = maxRadY
      while (rx >= 1 && ry >= 1) {
        const cand = best + ((rnd() * 2 - 1) * rx | 0) + ((rnd() * 2 - 1) * ry | 0) * w
        if (cand >= 0 && cand < w * h) {
          const d = dist(p, cand)
          if (d < bestD) {
            bestD = d
            best = cand
          }
        }
        rx = (rx / 2) | 0
        ry = (ry / 2) | 0
      }
      nn[p] = best
      bestDist[p] = bestD
    }

    const outDist = new Float32Array(w * h)
    const valR = new Float32Array(w * h)
    const valG = new Float32Array(w * h)
    const valB = new Float32Array(w * h)
    for (let i = 0; i < w * h; i++) outDist[i] = Infinity

    for (const t of holes) {
      const tx = t % w
      const ty = (t / w) | 0
      const q = nn[t]
      const qx = q % w
      const qy = (q / w) | 0
      const dt = bestDist[t]
      for (let dy = -pr; dy <= pr; dy++) {
        const py = ty + dy
        if (py < 0 || py >= h) continue
        for (let dx = -pr; dx <= pr; dx++) {
          const px = tx + dx
          if (px < 0 || px >= w) continue
          const pi = py * w + px
          if (!mask[pi] || dt >= outDist[pi]) continue
          const si = ((qy + dy) * w + (qx + dx)) * 3
          outDist[pi] = dt
          valR[pi] = cur[si]
          valG[pi] = cur[si + 1]
          valB[pi] = cur[si + 2]
        }
      }
    }
    for (const i of holes) {
      if (outDist[i] < Infinity) {
        cur[i * 3] = valR[i]
        cur[i * 3 + 1] = valG[i]
        cur[i * 3 + 2] = valB[i]
      }
    }

    smoothHoleEdge(cur, mask, w, h)
  }
  return cur
}

export interface InpaintOptions {
  quality?: 'fast' | 'standard' | 'fine'
  patch?: number
  margin?: number
  grow?: number
  onProgress?: EraserProgressCb
}

const QUALITY_CFG = {
  fast: { iters: 2, pr: 3, minSide: 48 },
  standard: { iters: 3, pr: 3, minSide: 48 },
  fine: { iters: 5, pr: 4, minSide: 40 },
}

/** 多尺度 PatchMatch 修复（只替换 mask=1 的像素，mask=0 原封不动） */
export function inpaint(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  mask: Uint8Array,
  opts: InpaintOptions = {},
): Uint8ClampedArray {
  const cfg = QUALITY_CFG[opts.quality ?? 'standard']
  const pr = opts.patch ?? cfg.pr
  const onProgress = opts.onProgress ?? (() => {})
  let seed = 0x9e3779b9
  const rnd = () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return ((seed >>> 0) % 1000000) / 1000000
  }

  const pyr: { img: Float32Array; mask: Uint8Array; w: number; h: number }[] = [
    { img: toRGB(data, w, h), mask, w, h },
  ]
  let lv = pyr[0]
  while (lv.w > cfg.minSide * 2 && lv.h > cfg.minSide * 2) {
    lv = downsample(lv.img, lv.mask, lv.w, lv.h)
    pyr.push(lv)
  }

  onProgress(0.05, `金字塔 ${pyr.length} 层`)

  let acc: { img: Float32Array; w: number; h: number } | null = null
  for (let k = pyr.length - 1; k >= 0; k--) {
    const level = pyr[k]
    let img: Float32Array
    if (!acc) {
      img = seedFill(level.img, level.mask, level.w, level.h)
    } else {
      img = upsample(acc.img, acc.w, acc.h, level.w, level.h)
      for (let i = 0; i < level.w * level.h; i++) {
        if (!level.mask[i]) {
          img[i * 3] = level.img[i * 3]
          img[i * 3 + 1] = level.img[i * 3 + 1]
          img[i * 3 + 2] = level.img[i * 3 + 2]
        }
      }
    }
    const iters = k === 0 ? cfg.iters : Math.max(2, cfg.iters - 1)
    acc = { img: patchMatchLevel(img, level.mask, level.w, level.h, pr, iters, rnd), w: level.w, h: level.h }
    onProgress(0.1 + (0.85 * (pyr.length - k)) / pyr.length, `第 ${pyr.length - k}/${pyr.length} 层`)
  }

  const out = new Uint8ClampedArray(data)
  if (acc) {
    for (let i = 0; i < w * h; i++) {
      if (!mask[i]) continue
      const j = i * 4
      const s = i * 3
      out[j] = acc.img[s]
      out[j + 1] = acc.img[s + 1]
      out[j + 2] = acc.img[s + 2]
      out[j + 3] = 255
    }
  }
  onProgress(1, '完成')
  return out
}

export function maskFromRects(
  w: number,
  h: number,
  rects: EraserRect[],
  opts: { grow?: number } = {},
): Uint8Array {
  const grow = opts.grow ?? 0
  const mask = new Uint8Array(w * h)
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x) - grow)
    const y0 = Math.max(0, Math.floor(r.y) - grow)
    const x1 = Math.min(w - 1, Math.ceil(r.x + r.w) + grow)
    const y1 = Math.min(h - 1, Math.ceil(r.y + r.h) + grow)
    for (let y = y0; y <= y1; y++) {
      const row = y * w
      for (let x = x0; x <= x1; x++) mask[row + x] = 1
    }
  }
  return mask
}

export function inpaintMasked(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  fullMask: Uint8Array,
  opts: InpaintOptions = {},
): Uint8ClampedArray {
  const margin = opts.margin ?? 96
  const onProgress = opts.onProgress ?? (() => {})
  let x0 = w
  let y0 = h
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < h; y++) {
    const row = y * w
    for (let x = 0; x < w; x++) {
      if (!fullMask[row + x]) continue
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
  }
  if (x1 < 0) return data

  const bx0 = Math.max(0, x0 - margin)
  const by0 = Math.max(0, y0 - margin)
  const bx1 = Math.min(w, x1 + 1 + margin)
  const by1 = Math.min(h, y1 + 1 + margin)
  const bw = bx1 - bx0
  const bh = by1 - by0

  const crop = new Uint8ClampedArray(bw * bh * 4)
  for (let y = 0; y < bh; y++) {
    const src = ((by0 + y) * w + bx0) * 4
    crop.set(data.subarray(src, src + bw * 4), y * bw * 4)
  }
  const localMask = new Uint8Array(bw * bh)
  for (let y = 0; y < bh; y++) {
    const src = (by0 + y) * w + bx0
    localMask.set(fullMask.subarray(src, src + bw), y * bw)
  }

  onProgress(0.02, `处理窗口 ${bw}×${bh}`)
  const fixed = inpaint(crop, bw, bh, localMask, {
    ...opts,
    onProgress: (p, l) => onProgress(0.02 + p * 0.96, l),
  })

  const out = new Uint8ClampedArray(data)
  for (let y = 0; y < bh; y++) {
    const dst = ((by0 + y) * w + bx0) * 4
    out.set(fixed.subarray(y * bw * 4, (y + 1) * bw * 4), dst)
  }
  onProgress(1, '完成')
  return out
}

export function inpaintRegion(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  rects: EraserRect[],
  opts: InpaintOptions = {},
): Uint8ClampedArray {
  if (!rects.length) return data
  const mask = maskFromRects(w, h, rects, { grow: opts.grow ?? 2 })
  return inpaintMasked(data, w, h, mask, opts)
}
