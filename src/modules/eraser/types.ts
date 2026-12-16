export interface EraserRect {
  x: number
  y: number
  w: number
  h: number
}

export interface EraserSticker {
  id: string
  assetId: string
  x: number
  y: number
  w: number
  h: number
  rot: number
  opacity: number
  z: number
}

export type EraserTool = 'box' | 'sticker'
export type EraserEngine = 'ai' | 'js'

export interface EraserHistorySnapshot {
  data: Uint8ClampedArray
  rects: EraserRect[]
  stickers: EraserSticker[]
}

export interface ModelSource {
  id: string
  label: string
  url: string
}

export type EraserProgressCb = (progress: number, label: string) => void
