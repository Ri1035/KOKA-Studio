/* 本地持久化（IndexedDB）
 *
 * 存什么：
 *   assets  素材库（Blob + 元数据）—— 刷新页面后仍在，不需要重新选文件夹
 *   kv.doc  当前画布（底图 PNG Blob + 文件名）—— 刷新后原图与贴纸布局一起恢复
 *   kv.stickers  贴纸布局（图像坐标，与底图解耦）
 *
 * 为什么不放 localStorage：素材是二进制 Blob，localStorage 只适合小字符串且有 5MB 上限。
 */

const DB_NAME = 'koka-eraser';
const DB_VER = 2;
const STORES = ['assets', 'kv'];

let _db = null;

function open() {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VER);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('assets')) db.createObjectStore('assets', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv', { keyPath: 'k' });
    };
    req.onsuccess = () => { _db = req.result; resolve(_db); };
    req.onerror = () => reject(req.error);
  });
}

function tx(store, mode) {
  return open().then(db => db.transaction(store, mode).objectStore(store));
}

const wrap = req => new Promise((res, rej) => {
  req.onsuccess = () => res(req.result);
  req.onerror = () => rej(req.error);
});

/* ---------- 素材库 ---------- */

export async function putAsset(asset) {
  const store = await tx('assets', 'readwrite');
  await wrap(store.put(asset));
  return asset.id;
}

export async function getAllAssets() {
  try {
    const store = await tx('assets', 'readonly');
    return (await wrap(store.getAll())) || [];
  } catch { return []; }
}

export async function deleteAsset(id) {
  const store = await tx('assets', 'readwrite');
  await wrap(store.delete(id));
}

export async function clearAssets() {
  const store = await tx('assets', 'readwrite');
  await wrap(store.clear());
}

/* ---------- 键值 ---------- */

export async function kvSet(k, v) {
  try {
    const store = await tx('kv', 'readwrite');
    await wrap(store.put({ k, v }));
  } catch (e) {
    console.warn('持久化失败', k, e);
  }
}

export async function kvGet(k) {
  try {
    const store = await tx('kv', 'readonly');
    const row = await wrap(store.get(k));
    return row ? row.v : null;
  } catch { return null; }
}

export async function kvDel(k) {
  try {
    const store = await tx('kv', 'readwrite');
    await wrap(store.delete(k));
  } catch { /* 忽略 */ }
}

/* ---------- 目录句柄（可选，用于"重新扫描文件夹"） ---------- */

export const putDirHandle = h => kvSet('dirHandle', h);
export const getDirHandle = () => kvGet('dirHandle');
