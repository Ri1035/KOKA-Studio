/* 模型分发：显式下载 / 多源回退 / 断点续传
 *
 * 为什么单独做一层（v0.3 的需求）：
 *   v0.2 是"点开始消除才去下载"，且只有一个源（hf-mirror）。
 *   用户网络下该镜像不稳定 → 失败率高，且失败后没有任何补救手段。
 *
 * 现在的行为：
 *   ① 顶栏「AI 模型」可以**主动**下载，不必先放图片；
 *   ② 多源按顺序回退，每个源单独报错，不静默；
 *   ③ 断点续传：中途断了用 Range 从已收字节继续，不从头再来；
 *   ④ 两种落点：存入浏览器缓存（推理直接用）/ 下载到磁盘（自己留存、离线部署）。
 */

/** 自建 R2 源：Cloudflare 在国内通常可达，且可配 CORS（详见 docs/PLAN.md） */
export const R2_BASE = 'https://pub-28dc9380f7924f1c8c373137944c8a38.r2.dev';

export const MODEL = {
  file: 'lama_fp32.onnx',
  bytes: 208_000_000,      // 约 198MiB，仅用于进度兜底（真实值以响应头为准）
  cacheKey: '/__model__/lama_fp32.onnx',
  cacheName: 'koka-eraser-model-v1',
};

export const SOURCES = [
  { id: 'r2',  label: '自建 R2',      url: `${R2_BASE}/${MODEL.file}` },
  { id: 'hfm', label: 'HF 镜像',      url: `https://hf-mirror.com/Carve/LaMa-ONNX/resolve/main/${MODEL.file}` },
  { id: 'hf',  label: 'HuggingFace',  url: `https://huggingface.co/Carve/LaMa-ONNX/resolve/main/${MODEL.file}` },
];

/* ---------- 缓存 ---------- */

export async function getCachedModel() {
  if (typeof caches === 'undefined') return null;
  try {
    const cache = await caches.open(MODEL.cacheName);
    const hit = await cache.match(MODEL.cacheKey);
    if (!hit) return null;
    return new Uint8Array(await hit.arrayBuffer());
  } catch { return null; }
}

export async function hasCachedModel() {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL.cacheName);
    return !!(await cache.match(MODEL.cacheKey));
  } catch { return false; }
}

export async function getCachedSize() {
  if (typeof caches === 'undefined') return 0;
  try {
    const cache = await caches.open(MODEL.cacheName);
    const hit = await cache.match(MODEL.cacheKey);
    if (!hit) return 0;
    const cl = Number(hit.headers.get('content-length') || 0);
    if (cl) return cl;
    // 旧版本写入的缓存没有 content-length 头 → 直接量一下
    return (await hit.arrayBuffer()).byteLength;
  } catch { return 0; }
}

async function putCache(bytes) {
  if (typeof caches === 'undefined') return;
  try {
    const cache = await caches.open(MODEL.cacheName);
    await cache.put(MODEL.cacheKey, new Response(bytes, {
      headers: { 'Content-Type': 'application/octet-stream', 'Content-Length': String(bytes.byteLength) },
    }));
  } catch (e) {
    // 配额不足等情况：不致命，只是下次仍需下载
    console.warn('模型缓存写入失败：', e);
  }
}

/* ---------- 下载（带续传） ---------- */

/**
 * 从单个源拉取，失败自动用 Range 续传（最多 retries 次）
 * @returns {Promise<Uint8Array>}
 */
async function fetchWithResume(url, { onProgress, retries = 3, signal } = {}) {
  let received = 0;
  let total = 0;
  const chunks = [];

  const emit = () => onProgress?.(total ? received / total : 0, received, total);

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (signal?.aborted) throw new Error('已取消');
    try {
      const headers = received > 0 ? { Range: `bytes=${received}-` } : {};
      const res = await fetch(url, { headers, mode: 'cors', signal });
      if (!res.ok && res.status !== 206) throw new Error('HTTP ' + res.status);

      // 总长度：206 时来自 Content-Range，否则 Content-Length
      const cr = res.headers.get('content-range');
      if (cr) {
        const m = cr.match(/\/(\d+)/);
        if (m) total = Number(m[1]);
      } else {
        const cl = Number(res.headers.get('content-length') || 0);
        if (cl) total = cl;
      }
      if (!res.body) {
        const buf = new Uint8Array(await res.arrayBuffer());
        received += buf.byteLength;
        chunks.push(buf);
        emit();
        break;
      }

      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        received += value.byteLength;
        emit();
      }
      // 收齐校验：能判断总长时必须对齐
      if (total && received < total) throw new Error(`数据不完整 ${received}/${total}`);
      break;
    } catch (e) {
      if (e?.name === 'AbortError') throw e;
      if (attempt === retries) throw e;
      await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
    }
  }

  const out = new Uint8Array(received);
  let off = 0;
  for (const c of chunks) { out.set(c, off); off += c.byteLength; }
  return out;
}

/**
 * 主动下载到浏览器缓存（多源回退）
 * @param {{onProgress?:Function, onSource?:Function, signal?:AbortSignal, only?:string}} opts
 */
export async function downloadModelToCache(opts = {}) {
  const { onProgress, onSource, signal, only } = opts;
  const list = only ? SOURCES.filter(s => s.id === only) : SOURCES;
  const errors = [];

  for (const src of list) {
    if (signal?.aborted) throw new Error('已取消');
    onSource?.(src);
    try {
      const bytes = await fetchWithResume(src.url, {
        signal,
        onProgress: (p, got, tot) => onProgress?.(p, got, tot, src),
      });
      if (bytes.byteLength < 1024 * 1024) throw new Error('返回内容过小，可能是错误页');
      await putCache(bytes);
      return { bytes, source: src, errors };
    } catch (e) {
      errors.push({ source: src, message: e?.message || String(e) });
      // 换下一个源
    }
  }
  const err = new Error('所有下载源均失败：' + errors.map(e => `${e.source.label}(${e.message})`).join('；'));
  err.details = errors;
  throw err;
}

/** 下载到磁盘（不写缓存，纯另存） */
export async function downloadModelToDisk(opts = {}) {
  const { bytes } = await downloadModelToCache(opts);
  const blob = new Blob([bytes], { type: 'application/octet-stream' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = MODEL.file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  return bytes.byteLength;
}

/** 从本地文件导入（用户用别的工具下载后手动载入） */
export async function importModelFile(file, opts = {}) {
  if (!file) throw new Error('未选择文件');
  if (file.size < 1024 * 1024) throw new Error('文件过小，可能不是模型（应约 198MB）');
  opts.onProgress?.(0.05, 0, file.size);
  const bytes = new Uint8Array(await file.arrayBuffer());
  opts.onProgress?.(0.9, bytes.byteLength, file.size);
  await putCache(bytes);
  opts.onProgress?.(1, bytes.byteLength, file.size);
  return bytes;
}

export const fmtMB = n => (n / 1048576).toFixed(1) + 'MB';
