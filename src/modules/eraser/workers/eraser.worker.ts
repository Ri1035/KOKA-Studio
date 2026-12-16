import { inpaintRegion, maskFromRects } from '../core/inpaint'
import { loadOrtWasm, runLamaInpaint } from '../core/lama'
import type { EraserEngine, EraserRect } from '../types'

interface WorkerReq {
  id: string
  engine: EraserEngine
  width: number
  height: number
  grow: number
  rects: EraserRect[]
  data: Uint8ClampedArray
  origin: string
}

self.onmessage = async (ev: MessageEvent<WorkerReq>) => {
  const { id, engine, width, height, grow, rects, data, origin } = ev.data
  const onProgress = (progress: number, label: string) => {
    self.postMessage({ id, type: 'progress', progress, label })
  }

  try {
    let out: Uint8ClampedArray
    if (engine === 'ai') {
      const mask = maskFromRects(width, height, rects, { grow })
      const wasmBaseUrl = new URL('/ort/', origin).href
      out = await runLamaInpaint(data, width, height, mask, loadOrtWasm, wasmBaseUrl, { onProgress })
    } else {
      out = inpaintRegion(data, width, height, rects, {
        quality: 'standard',
        grow,
        onProgress,
      })
    }
    const copy = new Uint8ClampedArray(out)
    self.postMessage(
      { id, type: 'done', data: copy },
      { transfer: [copy.buffer] },
    )
  } catch (err: unknown) {
    self.postMessage({
      id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    })
  }
}
