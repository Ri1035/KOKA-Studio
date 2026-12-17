import { detectFormat, isHeicFile } from '../core/format'
import type { ProcessMeta, TaskSpec, WorkerRequest, WorkerResponse } from '../core/types'

export interface PoolResult {
  blob: Blob
  meta: ProcessMeta
}

export type ProgressCallback = (label: string) => void

interface PendingJob {
  file: File
  spec: TaskSpec
  resolve: (r: PoolResult) => void
  reject: (e: Error) => void
}

const POOL_SIZE = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))

let workers: Worker[] | null = null
const idle: Worker[] = []
const queue: PendingJob[] = []
let removeBgChain: Promise<void> = Promise.resolve()

function getWorkers(): Worker[] | null {
  if (workers !== null) return workers
  try {
    workers = Array.from(
      { length: POOL_SIZE },
      () => new Worker(new URL('./pipeline.worker.ts', import.meta.url), { type: 'module' }),
    )
    idle.push(...workers)
    return workers
  } catch {
    workers = []
    return null
  }
}

async function runOnWorker(worker: Worker, job: PendingJob): Promise<void> {
  try {
    // 延迟到槽位空闲时再读取 ArrayBuffer，避免百图批量排队时瞬间占满内存
    const buffer = await job.file.arrayBuffer()
    const req: WorkerRequest = {
      id: crypto.randomUUID(),
      fileName: job.file.name,
      fileType: job.file.type,
      buffer,
      spec: job.spec,
    }
    await new Promise<void>((done) => {
      worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data
        if (res.ok) {
          job.resolve({ blob: new Blob([res.buffer], { type: res.mime }), meta: res.meta })
        } else {
          job.reject(new Error(res.error))
        }
        done()
      }
      worker.onerror = (e) => {
        job.reject(new Error(e.message || 'Worker 执行失败'))
        done()
      }
      // 主线程保留一份缓冲读取即可，无需 transfer 入站数据
      worker.postMessage(req)
    })
  } catch (err) {
    job.reject(err instanceof Error ? err : new Error(String(err)))
  } finally {
    idle.push(worker)
    dispatch()
  }
}

function dispatch() {
  while (idle.length > 0 && queue.length > 0) {
    const worker = idle.shift()!
    const job = queue.shift()!
    void runOnWorker(worker, job)
  }
}

function formatBgProgress(key: string, current: number, total: number): string {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0
  if (/fetch|model/i.test(key)) return `下载模型 ${pct}%`
  if (total > 0) return `本地抠图 ${pct}%`
  return '本地抠图中'
}

function runRemoveBgSerial(
  file: File,
  spec: TaskSpec,
  onProgress?: ProgressCallback,
): Promise<PoolResult> {
  const run = async (): Promise<PoolResult> => {
    if (!spec.removeBg) throw new Error('缺少抠图参数')
    onProgress?.('准备抠图引擎')
    const { removeBackground } = await import('../core/removeBg')
    const r = await removeBackground(file, spec.removeBg, (key, cur, total) => {
      onProgress?.(formatBgProgress(key, cur, total))
    })
    return {
      blob: r.blob,
      meta: {
        width: 0,
        height: 0,
        originalWidth: 0,
        originalHeight: 0,
        reached: true,
        format: 'png',
      },
    }
  }
  const next = removeBgChain.then(run, run)
  removeBgChain = next.then(
    () => undefined,
    () => undefined,
  )
  return next
}

/**
 * 提交图片处理任务。
 * - `dpi` 模式走轻量字节补丁快路径，零 WASM 开销；
 * - `remove-bg` 动态加载推理库并在主线程串行执行，透传模型下载进度；
 * - 其余编码/变换分发至 Web Worker 池，解耦主线程首屏包体。
 */
export async function runTask(
  file: File,
  spec: TaskSpec,
  onProgress?: ProgressCallback,
): Promise<PoolResult> {
  if (spec.mode === 'dpi') {
    const { processDpiTask } = await import('../core/dpiFast')
    const buffer = await file.arrayBuffer()
    const out = processDpiTask(buffer, file.name, file.type, spec.dpi)
    return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
  }

  if (spec.mode === 'remove-bg') {
    return runRemoveBgSerial(file, spec, onProgress)
  }

  // gifsicle-wasm-browser 内部自带独立 Blob Worker 且依赖全局 Element，heic-to 依赖 DOM，
  // 二者不可在 pipeline.worker 中执行，直接走主线程按需管线
  const inputFmt = detectFormat(file.name, file.type)
  if (spec.mode === 'gif' || inputFmt === 'gif' || isHeicFile(file.name, file.type)) {
    const { processImage } = await import('../core/pipeline')
    const buffer = await file.arrayBuffer()
    const out = await processImage(buffer, file.name, file.type, spec)
    return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
  }

  const list = getWorkers()
  if (list && list.length > 0) {
    return new Promise<PoolResult>((resolve, reject) => {
      queue.push({ file, spec, resolve, reject })
      dispatch()
    })
  }

  // Worker 不可用时再按需动态加载完整流水线（避免静态打入主线程 chunk）
  const { processImage } = await import('../core/pipeline')
  const buffer = await file.arrayBuffer()
  const out = await processImage(buffer, file.name, file.type, spec)
  return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
}
