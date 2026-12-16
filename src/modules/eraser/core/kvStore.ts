const DB_NAME = 'koka-eraser-workspace'
const DB_VER = 1
const STORE = 'kv'

let dbPromise: Promise<IDBDatabase> | null = null

function openKvDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB 不可用'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VER)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'k' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('打开消除工作区数据库失败'))
  })
  return dbPromise
}

export async function eraserKvSet(k: string, v: unknown): Promise<void> {
  try {
    const db = await openKvDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put({ k, v })
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    /* 隐私模式或配额限制时忽略 */
  }
}

export async function eraserKvGet<T>(k: string): Promise<T | null> {
  try {
    const db = await openKvDb()
    return await new Promise<T | null>((resolve) => {
      const tx = db.transaction(STORE, 'readonly')
      const req = tx.objectStore(STORE).get(k)
      req.onsuccess = () => {
        const row = req.result as { v?: T } | undefined
        resolve(row?.v ?? null)
      }
      req.onerror = () => resolve(null)
    })
  } catch {
    return null
  }
}
