import { processImage } from '../core/pipeline'
import type { ProcessMeta, TaskSpec, WorkerRequest, WorkerResponse } from '../core/types'

export interface PoolResult {
  blob: Blob
  meta: ProcessMeta
}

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

function runRemoveBgSerial(file: File, spec: TaskSpec): Promise<PoolResult> {
  const run = async (): Promise<PoolResult> => {
    const buffer = await file.arrayBuffer()
    const out = await processImage(buffer, file.name, file.type, spec)
    return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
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
 * Worker 不可用时回退主线程执行；抠图任务在主线程按队列串行执行以控制内存峰值。
 */
export async function runTask(
  file: File,
  spec: TaskSpec,
): Promise<PoolResult> {
  if (spec.mode === 'remove-bg') {
    return runRemoveBgSerial(file, spec)
  }

  const list = getWorkers()
  if (list && list.length > 0) {
    return new Promise<PoolResult>((resolve, reject) => {
      queue.push({ file, spec, resolve, reject })
      dispatch()
    })
  }

  const buffer = await file.arrayBuffer()
  const out = await processImage(buffer, file.name, file.type, spec)
  return { blob: new Blob([out.buffer], { type: out.mime }), meta: out.meta }
}
