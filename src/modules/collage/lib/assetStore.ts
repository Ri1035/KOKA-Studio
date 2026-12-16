import {
  clearSharedAssets,
  listSharedAssets,
  newSharedAssetId,
  removeSharedAsset,
  saveSharedAsset,
  type SharedAssetRecord,
} from '../../../shared/assetStore'
import type { AssetItem } from '../types'

/** 复用全局统一 IndexedDB 素材库，使拼图工坊与框选消除共享同一套贴纸素材 */
export type AssetRecord = SharedAssetRecord

export interface AssetBackend {
  list(): Promise<AssetItem[]>
  save(record: AssetRecord): Promise<AssetItem>
  remove(id: string): Promise<void>
  clear(): Promise<void>
  readonly label: string
}

class SharedIndexedDBBackend implements AssetBackend {
  readonly label = '本机共享 IndexedDB（拼图 / 消除通用）'

  list(): Promise<AssetItem[]> {
    return listSharedAssets()
  }

  save(record: AssetRecord): Promise<AssetItem> {
    return saveSharedAsset(record)
  }

  remove(id: string): Promise<void> {
    return removeSharedAsset(id)
  }

  clear(): Promise<void> {
    return clearSharedAssets()
  }
}

let backend: AssetBackend | null = null

export function getAssetBackend(): AssetBackend {
  if (!backend) backend = new SharedIndexedDBBackend()
  return backend
}

export function newAssetId(): string {
  return newSharedAssetId()
}
