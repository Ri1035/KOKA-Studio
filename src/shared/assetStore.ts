import type { AssetItem } from '../modules/collage/types'

export interface SharedAssetRecord {
  id: string
  name: string
  blob: Blob
  thumb: string
  width: number
  height: number
  size: number
  createdAt: number
  origin: 'upload' | 'edited'
}

const DB_NAME = 'koka-studio-assets'
const DB_VERSION = 1
const STORE_NAME = 'assets'
const LEGACY_DB_NAMES = ['pingtu-assets', 'koka-eraser'] as const
const MIGRATED_FLAG = 'koka_assets_migrated_v1'

let dbPromise: Promise<IDBDatabase> | null = null
let migrationPromise: Promise<void> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('打开统一素材库失败'))
  })
  return dbPromise
}

async function analyzeBlobQuick(blob: Blob, name: string): Promise<Pick<SharedAssetRecord, 'thumb' | 'width' | 'height'>> {
  const bitmap = await createImageBitmap(blob)
  try {
    const maxEdge = 160
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height, 1))
    const tw = Math.max(1, Math.round(bitmap.width * scale))
    const th = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = tw
    canvas.height = th
    const ctx = canvas.getContext('2d')
    ctx?.drawImage(bitmap, 0, 0, tw, th)
    const mime = /png|webp|gif|svg/i.test(blob.type || name) ? 'image/png' : 'image/jpeg'
    return {
      thumb: canvas.toDataURL(mime, 0.85),
      width: bitmap.width,
      height: bitmap.height,
    }
  } finally {
    bitmap.close()
  }
}

async function readLegacyDb(name: string): Promise<Record<string, unknown>[]> {
  if (typeof indexedDB === 'undefined') return []
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(name)
      let existed = true
      req.onupgradeneeded = () => {
        existed = false
        req.transaction?.abort()
      }
      req.onsuccess = () => {
        const db = req.result
        if (!existed || !db.objectStoreNames.contains('assets')) {
          db.close()
          resolve([])
          return
        }
        const tx = db.transaction('assets', 'readonly')
        const getReq = tx.objectStore('assets').getAll()
        getReq.onsuccess = () => {
          db.close()
          resolve((getReq.result as Record<string, unknown>[]) || [])
        }
        getReq.onerror = () => {
          db.close()
          resolve([])
        }
      }
      req.onerror = () => resolve([])
    } catch {
      resolve([])
    }
  })
}

async function migrateLegacyIfNeeded(): Promise<void> {
  if (migrationPromise) return migrationPromise
  migrationPromise = (async () => {
    try {
      if (typeof localStorage !== 'undefined' && localStorage.getItem(MIGRATED_FLAG) === '1') return
      const db = await openDb()
      const existingCount = await new Promise<number>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly')
        const req = tx.objectStore(STORE_NAME).count()
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => resolve(0)
      })
      if (existingCount === 0) {
        for (const legacyName of LEGACY_DB_NAMES) {
          const rows = await readLegacyDb(legacyName)
          for (const raw of rows) {
            const blob = raw.blob instanceof Blob ? raw.blob : null
            const id = typeof raw.id === 'string' ? raw.id : null
            const name = typeof raw.name === 'string' ? raw.name : 'asset'
            if (!blob || !id) continue
            let width = typeof raw.width === 'number' ? raw.width : typeof raw.w === 'number' ? raw.w : 0
            let height = typeof raw.height === 'number' ? raw.height : typeof raw.h === 'number' ? raw.h : 0
            let thumb = typeof raw.thumb === 'string' ? raw.thumb : ''
            if (!thumb || !width || !height) {
              try {
                const info = await analyzeBlobQuick(blob, name)
                width = width || info.width
                height = height || info.height
                thumb = thumb || info.thumb
              } catch {
                continue
              }
            }
            const record: SharedAssetRecord = {
              id,
              name,
              blob,
              thumb,
              width,
              height,
              size: typeof raw.size === 'number' ? raw.size : blob.size,
              createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
              origin: raw.origin === 'edited' ? 'edited' : 'upload',
            }
            await saveSharedAsset(record)
          }
        }
      }
      if (typeof localStorage !== 'undefined') localStorage.setItem(MIGRATED_FLAG, '1')
    } catch {
      /* 忽略迁移错误，不阻塞主流程 */
    }
  })()
  return migrationPromise
}

export async function listSharedAssets(): Promise<AssetItem[]> {
  await migrateLegacyIfNeeded()
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly')
    const req = tx.objectStore(STORE_NAME).getAll()
    req.onsuccess = () => {
      const records = (req.result as SharedAssetRecord[]).sort((a, b) => b.createdAt - a.createdAt)
      resolve(records)
    }
    req.onerror = () => reject(req.error ?? new Error('读取素材库失败'))
  })
}

export async function saveSharedAsset(record: SharedAssetRecord): Promise<AssetItem> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(record)
    tx.oncomplete = () => resolve(record)
    tx.onerror = () => reject(tx.error ?? new Error('保存素材失败'))
  })
}

export async function removeSharedAsset(id: string): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).delete(id)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('删除素材失败'))
  })
}

export async function clearSharedAssets(): Promise<void> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).clear()
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('清空素材库失败'))
  })
}

let seed = 0
export function newSharedAssetId(): string {
  seed += 1
  return `a${Date.now().toString(36)}${seed.toString(36)}`
}

export async function createSharedAssetFromFile(
  blob: Blob,
  name: string,
  origin: 'upload' | 'edited' = 'upload',
): Promise<AssetItem> {
  const { thumb, width, height } = await analyzeBlobQuick(blob, name)
  const record: SharedAssetRecord = {
    id: newSharedAssetId(),
    name,
    blob,
    thumb,
    width,
    height,
    size: blob.size,
    createdAt: Date.now(),
    origin,
  }
  return saveSharedAsset(record)
}
