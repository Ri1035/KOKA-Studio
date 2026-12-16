import { inpaintRegion, maskFromRects } from '../core/inpaint'
import { loadOrtWasm, runLamaInpaint } from '../core/lama'
import type { EraserEngine, EraserProgressCb, EraserRect } from '../types'

interface WorkerMsg {
  id: string
  type: 'progress' | 'done' | 'error'
  progress?: number
  label?: string
  data?: Uint8ClampedArray
  error?: string
}

let worker: Worker | null = null

function getWorker(): Worker | null {
  if (worker) return worker
  try {
    worker = new Worker(new URL('./eraser.worker.ts', import.meta.url), { type: 'module' })
    return worker
  } catch {
    return null
  }
}

/**
 * 执行框选消除（优先在隔离 Web Worker 中运行，避免阻塞界面并隔离 ONNX WASM 全局状态）。
 */
export async function runEraserInpaint(opts: {
  engine: EraserEngine
  width: number
  height: number
  grow: number
  rects: EraserRect[]
  data: Uint8ClampedArray
  onProgress?: EraserProgressCb
}): Promise<Uint8ClampedArray> {
  const { engine, width, height, grow, rects, data, onProgress } = opts
  const w = getWorker()
  if (w) {
    const id = crypto.randomUUID()
    const payload = new Uint8ClampedArray(data)
    return new Promise<Uint8ClampedArray>((resolve, reject) => {
      const cleanup = () => {
        w.removeEventListener('message', onMsg)
        w.removeEventListener('error', onErr)
      }
      const onMsg = (ev: MessageEvent<WorkerMsg>) => {
        const msg = ev.data
        if (msg.id !== id) return
        if (msg.type === 'progress') {
          onProgress?.(msg.progress ?? 0, msg.label ?? '')
        } else if (msg.type === 'done' && msg.data) {
          cleanup()
          resolve(msg.data)
        } else if (msg.type === 'error') {
          cleanup()
          reject(new Error(msg.error || '消除处理失败'))
        }
      }
      const onErr = (ev: ErrorEvent) => {
        cleanup()
        worker = null
        reject(new Error(ev.message || '消除 Worker 执行异常'))
      }
      w.addEventListener('message', onMsg)
      w.addEventListener('error', onErr)
      w.postMessage(
        {
          id,
          engine,
          width,
          height,
          grow,
          rects,
          data: payload,
          origin: globalThis.location.origin,
        },
        [payload.buffer],
      )
    })
  }

  // Worker 不可用时回退执行
  if (engine === 'ai') {
    const mask = maskFromRects(width, height, rects, { grow })
    const wasmBaseUrl = new URL('/ort/', globalThis.location.origin).href
    return runLamaInpaint(data, width, height, mask, loadOrtWasm, wasmBaseUrl, { onProgress })
  }

  return inpaintRegion(data, width, height, rects, {
    quality: 'standard',
    grow,
    onProgress,
  })
}
