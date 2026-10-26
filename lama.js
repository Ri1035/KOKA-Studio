/* LaMa（Large Mask inpainting）浏览器端推理
 *
 * 为什么用它：纯 JS 的经典方法（PatchMatch / Criminisi）在草地、岩石、毛发这类
 * 高熵纹理上最多做到 20~25dB，且会产生拼贴块或平板糊。LaMa 的快速傅里叶卷积（FFC）
 * 具备全局感受野，能接续结构与重复纹理，是当前浏览器可运行方案里质量最高的一档。
 *
 * 工程要点（都是踩过的坑）：
 *   ① **只能走 WASM**：FFC 里的广播加法在 WebGPU 上会报
 *      "Can't perform binary op on the given tensors"，或输出整片泛白；
 *   ② 模型固定 512×512，正确做法是**按比例 letterbox 到 512 再还原**，不要把整图压扁；
 *   ③ 输出量纲做自适应判断（0~1 还是 0~255），不同导出脚本不一致；
 *   ④ 198MB 首次下载后用 Cache Storage 缓存，二次使用秒开。
 */

const MODEL_URLS = [
  'https://hf-mirror.com/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx',
  'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx',
];
const CACHE_NAME = 'koka-eraser-model-v1';
const CACHE_KEY = '/__model__/lama_fp32.onnx';
const TILE = 512;

let _ort = null;
let _session = null;
let _loading = null;

/** 从缓存或网络取模型字节，带进度回调 */
async function fetchModel(onProgress) {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(CACHE_KEY);
      if (hit) {
        onProgress(1, '已命中本地缓存');
        return new Uint8Array(await hit.arrayBuffer());
      }
    } catch (e) { /* 缓存不可用则忽略 */ }
  }

  let lastErr = null;
  for (const url of MODEL_URLS) {
    try {
      const res = await fetch(url, { mode: 'cors' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const total = Number(res.headers.get('content-length') || 0);
      let buf;
      if (res.body && total) {
        const reader = res.body.getReader();
        const chunks = [];
        let got = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          onProgress(Math.min(0.98, got / total), `下载模型 ${(got / 1048576).toFixed(0)}/${(total / 1048576).toFixed(0)}MB`);
        }
        buf = new Uint8Array(got);
        let off = 0;
        for (const c of chunks) { buf.set(c, off); off += c.length; }
      } else {
        buf = new Uint8Array(await res.arrayBuffer());
      }
      if (typeof caches !== 'undefined') {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(CACHE_KEY, new Response(buf, { headers: { 'Content-Type': 'application/octet-stream' } }));
        } catch (e) { /* 配额不足则忽略 */ }
      }
      onProgress(1, '模型已就绪');
      return buf;
    } catch (e) {
      lastErr = e;
    }
  }
  throw new Error('模型下载失败：' + (lastErr && lastErr.message || '网络不可用'));
}

/** 加载（或复用）推理会话 */
export async function loadLama(onProgress = () => {}) {
  if (_session) return _session;
  if (_loading) return _loading;

  _loading = (async () => {
    onProgress(0.01, '初始化推理引擎');
    if (!_ort) {
      // 走 WASM 单线程：线程模式需要 cross-origin isolation，普通静态托管没有
      _ort = await import('./vendor/ort.wasm.min.mjs');
      /* 多线程需要 cross-origin isolation（COOP/COEP 头）。
         托管在 Cloudflare Pages 时由 _headers 注入；本地/未隔离环境自动退回单线程。 */
      const isolated = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
      _ort.env.wasm.numThreads = isolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
      // 用模块自身的 URL 解析 wasm 目录，避免页面层级不同导致 404
      _ort.env.wasm.wasmPaths = new URL('./vendor/', import.meta.url).href;
      _ort.env.logLevel = 'error';
    }
    const bytes = await fetchModel((p, label) => onProgress(0.02 + p * 0.78, label));
    onProgress(0.82, '编译模型（首次约 10–30 秒）');
    const session = await _ort.InferenceSession.create(bytes, {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    onProgress(1, 'AI 引擎就绪');
    _session = session;
    return session;
  })();

  try { return await _loading; } finally { _loading = null; }
}

export function isLamaReady() { return !!_session; }

/** 双线性缩放（RGB float32） */
function resizeRGB(src, sw, sh, dw, dh) {
  const out = new Float32Array(dw * dh * 3);
  const rx = sw / dw, ry = sh / dh;
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, (y + 0.5) * ry - 0.5);
    const y0 = Math.max(0, fy | 0), y1 = Math.min(sh - 1, y0 + 1), ty = Math.max(0, fy - y0);
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, (x + 0.5) * rx - 0.5);
      const x0 = Math.max(0, fx | 0), x1 = Math.min(sw - 1, x0 + 1), tx = Math.max(0, fx - x0);
      const di = (y * dw + x) * 3;
      for (let c = 0; c < 3; c++) {
        const p00 = src[(y0 * sw + x0) * 3 + c], p10 = src[(y0 * sw + x1) * 3 + c];
        const p01 = src[(y1 * sw + x0) * 3 + c], p11 = src[(y1 * sw + x1) * 3 + c];
        out[di + c] = (p00 * (1 - tx) + p10 * tx) * (1 - ty) + (p01 * (1 - tx) + p11 * tx) * ty;
      }
    }
  }
  return out;
}

/** mask 双线性缩放（返回 0/1 浮点） */
function resizeMask(src, sw, sh, dw, dh) {
  const out = new Float32Array(dw * dh);
  const rx = sw / dw, ry = sh / dh;
  for (let y = 0; y < dh; y++) {
    const y0 = Math.min(sh - 1, Math.round((y + 0.5) * ry - 0.5));
    for (let x = 0; x < dw; x++) {
      const x0 = Math.min(sw - 1, Math.round((x + 0.5) * rx - 0.5));
      out[y * dw + x] = src[y0 * sw + x0] ? 1 : 0;
    }
  }
  return out;
}

/**
 * 对给定区域做 LaMa 修复
 * @param {Uint8ClampedArray} rgba 全图 RGBA
 * @param {number} w
 * @param {number} h
 * @param {Uint8Array} fullMask 1 = 待修复
 * @param {{onProgress?:Function, margin?:number}} opts
 * @returns {Promise<Uint8ClampedArray>}
 */
export async function lamaInpaint(rgba, w, h, fullMask, opts = {}) {
  const onProgress = opts.onProgress || (() => {});
  const session = await loadLama((p, l) => onProgress(p * 0.6, l));

  // 取 mask 外接框 + 边距，尽量让 512 窗口覆盖足够上下文
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) if (fullMask[row + x]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return rgba;

  const cw = x1 - x0 + 1, ch = y1 - y0 + 1;
  const margin = opts.margin ?? Math.round(Math.max(cw, ch) * 0.6);
  const bx0 = Math.max(0, x0 - margin), by0 = Math.max(0, y0 - margin);
  const bx1 = Math.min(w, x1 + 1 + margin), by1 = Math.min(h, y1 + 1 + margin);
  const bw = bx1 - bx0, bh = by1 - by0;

  // 裁切 + 转 float RGB
  const src = new Float32Array(bw * bh * 3);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const si = ((by0 + y) * w + (bx0 + x)) * 4;
      const di = (y * bw + x) * 3;
      src[di] = rgba[si]; src[di + 1] = rgba[si + 1]; src[di + 2] = rgba[si + 2];
    }
  }
  const localMask = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    const s = (by0 + y) * w + bx0;
    localMask.set(fullMask.subarray(s, s + bw), y * bw);
  }

  // letterbox 到 512（等比，居中，用边缘复制填充）
  const scale = Math.min(TILE / bw, TILE / bh);
  const dw = Math.max(1, Math.round(bw * scale)), dh = Math.max(1, Math.round(bh * scale));
  const ox = Math.floor((TILE - dw) / 2), oy = Math.floor((TILE - dh) / 2);

  const img512 = new Float32Array(1 * 3 * TILE * TILE);
  const msk512 = new Float32Array(1 * 1 * TILE * TILE);
  const resizedImg = resizeRGB(src, bw, bh, dw, dh);
  const resizedMask = resizeMask(localMask, bw, bh, dw, dh);
  // 先填边（复制最近像素）
  for (let y = 0; y < TILE; y++) {
    const sy = Math.min(dh - 1, Math.max(0, y - oy));
    for (let x = 0; x < TILE; x++) {
      const sx = Math.min(dw - 1, Math.max(0, x - ox));
      const si = (sy * dw + sx) * 3;
      const ti = y * TILE + x;
      img512[ti] = resizedImg[si] / 255;
      img512[TILE * TILE + ti] = resizedImg[si + 1] / 255;
      img512[2 * TILE * TILE + ti] = resizedImg[si + 2] / 255;
      msk512[ti] = resizedMask[sy * dw + sx] > 0 ? 1 : 0;
    }
  }

  onProgress(0.62, 'AI 推理中');
  const feeds = {};
  const inNames = session.inputNames;
  feeds[inNames[0]] = new _ort.Tensor('float32', img512, [1, 3, TILE, TILE]);
  if (inNames[1]) feeds[inNames[1]] = new _ort.Tensor('float32', msk512, [1, 1, TILE, TILE]);

  const t0 = performance.now();
  const out = await session.run(feeds);
  const outTensor = out[session.outputNames[0]];
  const data = outTensor.data;
  onProgress(0.9, `AI 推理完成 ${Math.round(performance.now() - t0)}ms`);

  // 量纲自适应：0~1 还是 0~255
  let maxV = 0;
  for (let i = 0; i < data.length; i += 997) if (data[i] > maxV) maxV = data[i];
  const mul = maxV <= 1.5 ? 255 : 1;

  // 从 512 取回中心区域 → 缩回 bw×bh
  const center = new Float32Array(dw * dh * 3);
  for (let y = 0; y < dh; y++) {
    for (let x = 0; x < dw; x++) {
      const si = (y + oy) * TILE + (x + ox);
      const di = (y * dw + x) * 3;
      center[di] = data[si] * mul;
      center[di + 1] = data[TILE * TILE + si] * mul;
      center[di + 2] = data[2 * TILE * TILE + si] * mul;
    }
  }
  const back = resizeRGB(center, dw, dh, bw, bh);

  // 只回填 mask 内像素
  const res = new Uint8ClampedArray(rgba);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const li = y * bw + x;
      if (!localMask[li]) continue;
      const di = ((by0 + y) * w + (bx0 + x)) * 4;
      res[di] = back[li * 3];
      res[di + 1] = back[li * 3 + 1];
      res[di + 2] = back[li * 3 + 2];
      res[di + 3] = 255;
    }
  }
  onProgress(1, '完成');
  return res;
}
