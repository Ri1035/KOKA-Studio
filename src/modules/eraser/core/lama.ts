import type { EraserProgressCb } from '../types'
import { downloadModelToCache, fmtMB, getCachedModel } from './model'

const TILE = 512

type OrtSession = {
  inputNames: readonly string[]
  outputNames: readonly string[]
  run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array | ArrayLike<number> }>>
}

type OrtModule = {
  env: {
    logLevel: string
    wasm: { numThreads: number; wasmPaths: string }
  }
  InferenceSession: {
    create(buffer: Uint8Array, options: Record<string, unknown>): Promise<OrtSession>
  }
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown
}

let session: OrtSession | null = null
let loading: Promise<OrtSession> | null = null
let ortModule: OrtModule | null = null

async function ensureBytes(onProgress: EraserProgressCb): Promise<Uint8Array> {
  const cached = await getCachedModel()
  if (cached) {
    onProgress(0.79, `模型已缓存（${fmtMB(cached.byteLength)}）`)
    return cached
  }
  const r = await downloadModelToCache({
    onProgress: (p, got, tot, src) =>
      onProgress(0.02 + p * 0.76, `下载模型 ${fmtMB(got)}/${fmtMB(tot)}（${src.label}）`),
  })
  return r.bytes
}

/**
 * 加载并缓存 LaMa ONNX 会话（始终在隔离的 Worker 内运行单线程 WASM，不污染主线程 @imgly）。
 */
export async function loadLamaSession(
  loadOrt: () => Promise<OrtModule>,
  wasmBaseUrl: string,
  onProgress: EraserProgressCb = () => {},
): Promise<{ ort: OrtModule; session: OrtSession }> {
  if (session && ortModule) return { ort: ortModule, session }
  if (loading && ortModule) return { ort: ortModule, session: await loading }

  loading = (async () => {
    onProgress(0.01, '初始化推理引擎')
    if (!ortModule) {
      ortModule = await loadOrt()
      ortModule.env.wasm.numThreads = 1
      ortModule.env.wasm.wasmPaths = wasmBaseUrl
      ortModule.env.logLevel = 'error'
    }
    const bytes = await ensureBytes(onProgress)
    onProgress(0.82, '编译模型（首次约 10–30 秒）')
    session = await ortModule.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    })
    onProgress(1, 'AI 引擎就绪')
    return session
  })()

  try {
    const s = await loading
    return { ort: ortModule!, session: s }
  } finally {
    loading = null
  }
}

function resizeRGB(src: Float32Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh * 3)
  const rx = sw / dw
  const ry = sh / dh
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, (y + 0.5) * ry - 0.5)
    const y0 = Math.max(0, fy | 0)
    const y1 = Math.min(sh - 1, y0 + 1)
    const ty = Math.max(0, fy - y0)
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, (x + 0.5) * rx - 0.5)
      const x0 = Math.max(0, fx | 0)
      const x1 = Math.min(sw - 1, x0 + 1)
      const tx = Math.max(0, fx - x0)
      const di = (y * dw + x) * 3
      for (let c = 0; c < 3; c++) {
        const p00 = src[(y0 * sw + x0) * 3 + c]
        const p10 = src[(y0 * sw + x1) * 3 + c]
        const p01 = src[(y1 * sw + x0) * 3 + c]
        const p11 = src[(y1 * sw + x1) * 3 + c]
        out[di + c] = (p00 * (1 - tx) + p10 * tx) * (1 - ty) + (p01 * (1 - tx) + p11 * tx) * ty
      }
    }
  }
  return out
}

function resizeMask(src: Uint8Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh)
  const rx = sw / dw
  const ry = sh / dh
  for (let y = 0; y < dh; y++) {
    const y0 = Math.min(sh - 1, Math.round((y + 0.5) * ry - 0.5))
    for (let x = 0; x < dw; x++) {
      const x0 = Math.min(sw - 1, Math.round((x + 0.5) * rx - 0.5))
      out[y * dw + x] = src[y0 * sw + x0] ? 1 : 0
    }
  }
  return out
}

export const loadOrtWasm = async (): Promise<OrtModule> => {
  const mod = await import('onnxruntime-web/wasm')
  return mod as unknown as OrtModule
}

export async function runLamaInpaint(
  rgba: Uint8ClampedArray,
  w: number,
  h: number,
  fullMask: Uint8Array,
  loadOrt: () => Promise<OrtModule>,
  wasmBaseUrl: string,
  opts: { onProgress?: EraserProgressCb; margin?: number } = {},
): Promise<Uint8ClampedArray> {
  const onProgress = opts.onProgress ?? (() => {})
  const { ort, session: s } = await loadLamaSession(loadOrt, wasmBaseUrl, (p, l) =>
    onProgress(p * 0.6, l),
  )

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
  if (x1 < 0) return rgba

  const cw = x1 - x0 + 1
  const ch = y1 - y0 + 1
  const margin = opts.margin ?? Math.round(Math.max(cw, ch) * 0.6)
  const bx0 = Math.max(0, x0 - margin)
  const by0 = Math.max(0, y0 - margin)
  const bx1 = Math.min(w, x1 + 1 + margin)
  const by1 = Math.min(h, y1 + 1 + margin)
  const bw = bx1 - bx0
  const bh = by1 - by0

  const src = new Float32Array(bw * bh * 3)
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const si = ((by0 + y) * w + (bx0 + x)) * 4
      const di = (y * bw + x) * 3
      src[di] = rgba[si]
      src[di + 1] = rgba[si + 1]
      src[di + 2] = rgba[si + 2]
    }
  }
  const localMask = new Uint8Array(bw * bh)
  for (let y = 0; y < bh; y++) {
    const st = (by0 + y) * w + bx0
    localMask.set(fullMask.subarray(st, st + bw), y * bw)
  }

  const scale = Math.min(TILE / bw, TILE / bh)
  const dw = Math.max(1, Math.round(bw * scale))
  const dh = Math.max(1, Math.round(bh * scale))
  const ox = Math.floor((TILE - dw) / 2)
  const oy = Math.floor((TILE - dh) / 2)

  const img512 = new Float32Array(1 * 3 * TILE * TILE)
  const msk512 = new Float32Array(1 * 1 * TILE * TILE)
  const resizedImg = resizeRGB(src, bw, bh, dw, dh)
  const resizedMask = resizeMask(localMask, bw, bh, dw, dh)

  for (let y = 0; y < TILE; y++) {
    const sy = Math.min(dh - 1, Math.max(0, y - oy))
    for (let x = 0; x < TILE; x++) {
      const sx = Math.min(dw - 1, Math.max(0, x - ox))
      const si = (sy * dw + sx) * 3
      const ti = y * TILE + x
      img512[ti] = resizedImg[si] / 255
      img512[TILE * TILE + ti] = resizedImg[si + 1] / 255
      img512[2 * TILE * TILE + ti] = resizedImg[si + 2] / 255
      msk512[ti] = resizedMask[sy * dw + sx] > 0 ? 1 : 0
    }
  }

  onProgress(0.62, 'AI 推理中')
  const feeds: Record<string, unknown> = {}
  feeds[s.inputNames[0]] = new ort.Tensor('float32', img512, [1, 3, TILE, TILE])
  if (s.inputNames[1]) feeds[s.inputNames[1]] = new ort.Tensor('float32', msk512, [1, 1, TILE, TILE])

  const t0 = performance.now()
  const out = await s.run(feeds)
  const data = out[s.outputNames[0]].data
  onProgress(0.9, `AI 推理完成 ${Math.round(performance.now() - t0)}ms`)

  let maxV = 0
  for (let i = 0; i < data.length; i += 997) {
    if (data[i] > maxV) maxV = data[i]
  }
  const mul = maxV <= 1.5 ? 255 : 1

  const center = new Float32Array(dw * dh * 3)
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const si = (y + oy) * TILE + (x + ox)
      const di = (y * dw + x) * 3
      center[di] = Number(data[si]) * mul
      center[di + 1] = Number(data[TILE * TILE + si]) * mul
      center[di + 2] = Number(data[2 * TILE * TILE + si]) * mul
    }
  }
  const back = resizeRGB(center, dw, dh, bw, bh)

  const res = new Uint8ClampedArray(rgba)
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const li = y * bw + x
      if (!localMask[li]) continue
      const di = ((by0 + y) * w + (bx0 + x)) * 4
      res[di] = back[li * 3]
      res[di + 1] = back[li * 3 + 1]
      res[di + 2] = back[li * 3 + 2]
      res[di + 3] = 255
    }
  }
  onProgress(1, '完成')
  return res
}
