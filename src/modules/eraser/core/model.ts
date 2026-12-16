import type { ModelSource } from '../types'

export const R2_BASE = 'https://pub-28dc9380f7924f1c8c373137944c8a38.r2.dev'

export const MODEL = {
  file: 'lama_fp32.onnx',
  bytes: 208_000_000,
  cacheKey: '/__model__/lama_fp32.onnx',
  cacheName: 'koka-eraser-model-v1',
}

export const SOURCES: ModelSource[] = [
  { id: 'r2', label: '自建 R2', url: `${R2_BASE}/${MODEL.file}` },
  { id: 'hfm', label: 'HF 镜像', url: `https://hf-mirror.com/Carve/LaMa-ONNX/resolve/main/${MODEL.file}` },
  { id: 'hf', label: 'HuggingFace', url: `https://huggingface.co/Carve/LaMa-ONNX/resolve/main/${MODEL.file}` },
]

export async function getCachedModel(): Promise<Uint8Array | null> {
  if (typeof caches === 'undefined') return null
  try {
    const cache = await caches.open(MODEL.cacheName)
    const hit = await cache.match(MODEL.cacheKey)
    if (!hit) return null
    return new Uint8Array(await hit.arrayBuffer())
  } catch {
    return null
  }
}

export async function hasCachedModel(): Promise<boolean> {
  if (typeof caches === 'undefined') return false
  try {
    const cache = await caches.open(MODEL.cacheName)
    return !!(await cache.match(MODEL.cacheKey))
  } catch {
    return false
  }
}

export async function getCachedSize(): Promise<number> {
  if (typeof caches === 'undefined') return 0
  try {
    const cache = await caches.open(MODEL.cacheName)
    const hit = await cache.match(MODEL.cacheKey)
    if (!hit) return 0
    const cl = Number(hit.headers.get('content-length') || 0)
    if (cl) return cl
    return (await hit.arrayBuffer()).byteLength
  } catch {
    return 0
  }
}

async function putCache(bytes: Uint8Array): Promise<void> {
  if (typeof caches === 'undefined') return
  try {
    const cache = await caches.open(MODEL.cacheName)
    const copy = new Uint8Array(bytes)
    await cache.put(
      MODEL.cacheKey,
      new Response(copy.buffer, {
        headers: {
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(copy.byteLength),
        },
      }),
    )
  } catch {
    /* 配额不足时不致命 */
  }
}

interface FetchOpts {
  onProgress?: (p: number, got: number, total: number) => void
  retries?: number
  signal?: AbortSignal
}

async function fetchWithResume(url: string, opts: FetchOpts = {}): Promise<Uint8Array> {
  const { onProgress, retries = 3, signal } = opts
  let received = 0
  let total = 0
  const chunks: Uint8Array[] = []
  const emit = () => onProgress?.(total ? received / total : 0, received, total)

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new Error('已取消')
    try {
      const headers: Record<string, string> = received > 0 ? { Range: `bytes=${received}-` } : {}
      const res = await fetch(url, { headers, mode: 'cors', signal })
      if (!res.ok && res.status !== 206) throw new Error(`HTTP ${res.status}`)

      const cr = res.headers.get('content-range')
      if (cr) {
        const m = cr.match(/\/(\d+)/)
        if (m) total = Number(m[1])
      } else {
        const cl = Number(res.headers.get('content-length') || 0)
        if (cl) total = cl
      }

      if (!res.body) {
        const buf = new Uint8Array(await res.arrayBuffer())
        received += buf.byteLength
        chunks.push(buf)
        emit()
        break
      }

      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        chunks.push(value)
        received += value.byteLength
        emit()
      }
      if (total && received < total) throw new Error(`数据不完整 ${received}/${total}`)
      break
    } catch (e: unknown) {
      if (e instanceof DOMException && e.name === 'AbortError') throw e
      if (attempt === retries) throw e
      await new Promise((r) => setTimeout(r, 800 * (attempt + 1)))
    }
  }

  const out = new Uint8Array(received)
  let off = 0
  for (const c of chunks) {
    out.set(c, off)
    off += c.byteLength
  }
  return out
}

export interface DownloadModelOpts {
  onProgress?: (p: number, got: number, total: number, src: ModelSource) => void
  onSource?: (src: ModelSource) => void
  signal?: AbortSignal
  only?: string
}

export async function downloadModelToCache(opts: DownloadModelOpts = {}) {
  const { onProgress, onSource, signal, only } = opts
  const list = only ? SOURCES.filter((s) => s.id === only) : SOURCES
  const errors: { source: ModelSource; message: string }[] = []

  for (const src of list) {
    if (signal?.aborted) throw new Error('已取消')
    onSource?.(src)
    try {
      const bytes = await fetchWithResume(src.url, {
        signal,
        onProgress: (p, got, tot) => onProgress?.(p, got, tot, src),
      })
      if (bytes.byteLength < 1024 * 1024) throw new Error('返回内容过小，可能是错误页')
      await putCache(bytes)
      return { bytes, source: src, errors }
    } catch (e: unknown) {
      errors.push({ source: src, message: e instanceof Error ? e.message : String(e) })
    }
  }
  throw new Error(
    '所有下载源均失败：' + errors.map((e) => `${e.source.label}(${e.message})`).join('；'),
  )
}

export async function downloadModelToDisk(opts: DownloadModelOpts = {}): Promise<number> {
  const { bytes } = await downloadModelToCache(opts)
  const copy = new Uint8Array(bytes)
  const blob = new Blob([copy.buffer], { type: 'application/octet-stream' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = MODEL.file
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return bytes.byteLength
}

export async function importModelFile(
  file: File,
  opts: { onProgress?: (p: number, got: number, total: number) => void } = {},
): Promise<Uint8Array> {
  if (!file) throw new Error('未选择文件')
  if (file.size < 1024 * 1024) throw new Error('文件过小，可能不是模型（应约 198MB）')
  opts.onProgress?.(0.05, 0, file.size)
  const bytes = new Uint8Array(await file.arrayBuffer())
  opts.onProgress?.(0.9, bytes.byteLength, file.size)
  await putCache(bytes)
  opts.onProgress?.(1, bytes.byteLength, file.size)
  return bytes
}

export const fmtMB = (n: number): string => `${(n / 1048576).toFixed(1)} MB`
