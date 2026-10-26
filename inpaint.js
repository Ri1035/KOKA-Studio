/* KOKA-Eraser · 修复引擎
 *
 * 设计取舍（为什么不用 ONNX 模型）：
 *   1. Cloudflare Pages 单文件上限 25MiB —— LaMa(198MB)/MI-GAN(28MB) 都传不上去；
 *   2. 纯前端零依赖可离线，打开即用；
 *   3. 艺术字/碎块这类目标，本质是「从周围纹理里找料补洞」，经典 exemplar 方法足够。
 *
 * 算法：多尺度 PatchMatch（Wexler/Barnes 系）纹理合成
 *   ① 构建高斯金字塔，最粗层先估算低频结构；
 *   ② 每层用 PatchMatch 求每个洞内像素的最近邻块（随机初始化 + 邻域传播 + 随机搜索）；
 *   ③ 用最近邻块投票重建洞内颜色；
 *   ④ 逐层上采样细化，最后贴回原图。
 *   相比逐块贪心搜索，PatchMatch 的传播机制把每像素复杂度从 O(候选数) 降到 O(常数)，
 *   使大洞也能在数百毫秒内完成。
 *
 * 只修改 mask=1 的像素，mask=0 的像素逐字节保持原值（"框外零损失"由此保证）。
 */

/* ---------- 基础工具 ---------- */

/** 可分离最大值滤波（膨胀），r = 半径，返回 Uint8Array */
function dilate(mask, w, h, r) {
  if (r <= 0) return mask.slice();
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    // 水平
    for (let x = 0; x < w; x++) {
      let v = 0;
      const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
      for (let xx = x0; xx <= x1; xx++) { if (mask[row + xx]) { v = 1; break; } }
      tmp[row + x] = v;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let v = 0;
      const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
      for (let yy = y0; yy <= y1; yy++) { if (tmp[yy * w + x]) { v = 1; break; } }
      out[y * w + x] = v;
    }
  }
  return out;
}

/** RGBA(Clamped) → Float32 RGB 平面 */
function toRGB(data, w, h) {
  const out = new Float32Array(w * h * 3);
  for (let i = 0, j = 0; i < w * h; i++, j += 4) {
    out[i * 3] = data[j]; out[i * 3 + 1] = data[j + 1]; out[i * 3 + 2] = data[j + 2];
  }
  return out;
}

/** 2× 盒式下采样（RGB + mask） */
function downsample(img, mask, w, h) {
  const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1);
  const o = new Float32Array(w2 * h2 * 3);
  const m = new Uint8Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    for (let x = 0; x < w2; x++) {
      const sx = x * 2, sy = y * 2;
      let r = 0, g = 0, b = 0, n = 0, any = 0;
      for (let dy = 0; dy < 2; dy++) {
        const yy = Math.min(h - 1, sy + dy);
        for (let dx = 0; dx < 2; dx++) {
          const xx = Math.min(w - 1, sx + dx);
          const si = (yy * w + xx) * 3;
          r += img[si]; g += img[si + 1]; b += img[si + 2]; n++;
          if (mask[yy * w + xx]) any = 1;
        }
      }
      const di = (y * w2 + x) * 3;
      o[di] = r / n; o[di + 1] = g / n; o[di + 2] = b / n;
      m[y * w2 + x] = any;
    }
  }
  return { img: o, mask: m, w: w2, h: h2 };
}

/** 2× 双线性上采样（RGB），mask 用最近邻 */
function upsample(img, mask, w, h, w2, h2) {
  const o = new Float32Array(w2 * h2 * 3);
  const sx = w / w2, sy = h / h2;
  for (let y = 0; y < h2; y++) {
    const fy = Math.min(h - 1, y * sy);
    const y0 = fy | 0, y1 = Math.min(h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w2; x++) {
      const fx = Math.min(w - 1, x * sx);
      const x0 = fx | 0, x1 = Math.min(w - 1, x0 + 1), tx = fx - x0;
      const di = (y * w2 + x) * 3;
      for (let c = 0; c < 3; c++) {
        const p00 = img[(y0 * w + x0) * 3 + c], p10 = img[(y0 * w + x1) * 3 + c];
        const p01 = img[(y1 * w + x0) * 3 + c], p11 = img[(y1 * w + x1) * 3 + c];
        o[di + c] = (p00 * (1 - tx) + p10 * tx) * (1 - ty) + (p01 * (1 - tx) + p11 * tx) * ty;
      }
    }
  }
  return { img: o, mask };
}

/** BFS 由边界向内填充，作为最粗层初值（避免随机初值收敛慢） */
function seedFill(img, mask, w, h) {
  const out = Float32Array.from(img);
  const known = new Uint8Array(w * h);
  const queue = [];
  for (let i = 0; i < w * h; i++) if (!mask[i]) { known[i] = 1; }
  // 从洞边界开始
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      if ((x > 0 && known[i - 1]) || (x < w - 1 && known[i + 1]) ||
          (y > 0 && known[i - w]) || (y < h - 1 && known[i + w])) queue.push(i);
    }
  }
  let head = 0;
  while (head < queue.length) {
    const i = queue[head++];
    if (known[i]) continue;
    const x = i % w, y = (i / w) | 0;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy; if (yy < 0 || yy >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx; if (xx < 0 || xx >= w) continue;
        const j = yy * w + xx;
        if (!known[j]) continue;
        r += out[j * 3]; g += out[j * 3 + 1]; b += out[j * 3 + 2]; n++;
      }
    }
    if (!n) continue;
    out[i * 3] = r / n; out[i * 3 + 1] = g / n; out[i * 3 + 2] = b / n;
    known[i] = 1;
    if (x > 0 && !known[i - 1]) queue.push(i - 1);
    if (x < w - 1 && !known[i + 1]) queue.push(i + 1);
    if (y > 0 && !known[i - w]) queue.push(i - w);
    if (y < h - 1 && !known[i + w]) queue.push(i + w);
  }
  return out;
}

/* ---------- PatchMatch 主体 ---------- */

/**
 * 单层 PatchMatch 修复
 * @param {Float32Array} img  RGB 平面（长度 w*h*3）
 * @param {Uint8Array} mask   1 = 待修复
 * @returns {Float32Array}    修复后的 RGB
 */
function patchMatchLevel(img, mask, w, h, pr, iters, rnd) {
  const cur = Float32Array.from(img);
  const srcValid = new Uint8Array(w * h);      // 源块中心合法（整块全在已知区）
  const blocked = dilate(mask, w, h, pr);      // 膨胀后的禁区
  for (let i = 0; i < w * h; i++) srcValid[i] = blocked[i] ? 0 : 1;

  // 洞内像素列表
  const holes = [];
  for (let i = 0; i < w * h; i++) if (mask[i]) holes.push(i);
  if (!holes.length) return cur;

  // 源候选列表（预筛，避免每步重复判断）
  const srcList = [];
  for (let y = pr; y < h - pr; y++) {
    for (let x = pr; x < w - pr; x++) {
      const i = y * w + x;
      if (srcValid[i]) srcList.push(i);
    }
  }
  if (!srcList.length) return cur;

  // NNF：每个洞像素记录源中心
  const nn = new Int32Array(w * h);
  for (const i of holes) nn[i] = srcList[(rnd() * srcList.length) | 0];
  const maxRadX = Math.max(1, (w / 2) | 0), maxRadY = Math.max(1, (h / 2) | 0);
  const x0lim = pr, x1lim = w - 1 - pr, y0lim = pr, y1lim = h - 1 - pr;

  /* 距离加权：**已知像素权重 1，洞内像素权重 0.15**。
     没有这个权重，洞内初值（seedFill 的平滑结果）会成为"自我参照"，
     最近邻不断匹配到自身的平滑块 → 越迭代越糊（v0.2 实测到的平板灰故障）。 */
  const HEIGHT_KNOWN = 1, WEIGHT_HOLE = 0.15;

  function dist(p, q) {
    const px = p % w, py = (p / w) | 0;
    const qx = q % w, qy = (q / w) | 0;
    if (qx < x0lim || qx > x1lim || qy < y0lim || qy > y1lim) return Infinity;
    let d = 0;
    for (let dy = -pr; dy <= pr; dy++) {
      const rowT = (py + dy) * w, rowS = (qy + dy) * w;
      for (let dx = -pr; dx <= pr; dx++) {
        const pi = rowT + (px + dx), si = rowS + (qx + dx);
        const wgt = mask[pi] ? WEIGHT_HOLE : HEIGHT_KNOWN;
        const i1 = pi * 3, i2 = si * 3;
        const a = cur[i1] - img[i2], b = cur[i1 + 1] - img[i2 + 1], c = cur[i1 + 2] - img[i2 + 2];
        d += wgt * (a * a + b * b + c * c);
      }
    }
    return d;
  }

  const W1 = w;
  const bestDist = new Float32Array(w * h);   // 每个洞像素"最近邻块"的距离

  for (let it = 0; it < iters; it++) {
    const forward = (it & 1) === 0;
    const order = forward ? holes : holes.slice().reverse();

    for (const p of order) {
      const px = p % W1, py = (p / W1) | 0;
      let best = nn[p], bestD = dist(p, best);

      // 邻域传播
      const nb = forward
        ? [px > x0lim ? p - 1 : -1, py > y0lim ? p - W1 : -1]
        : [px < x1lim ? p + 1 : -1, py < y1lim ? p + W1 : -1];
      for (const q0 of nb) {
        if (q0 < 0) continue;
        const dx = (q0 % W1) - px, dy = ((q0 / W1) | 0) - py;
        const cand = best + dx + dy * W1;
        if (cand < 0 || cand >= w * h) continue;
        const d = dist(p, cand);
        if (d < bestD) { bestD = d; best = cand; }
      }

      // 随机搜索（指数收缩）
      let rx = maxRadX, ry = maxRadY;
      while (rx >= 1 && ry >= 1) {
        const cand = best + ((rnd() * 2 - 1) * rx | 0) + ((rnd() * 2 - 1) * ry | 0) * W1;
        if (cand >= 0 && cand < w * h) {
          const d = dist(p, cand);
          if (d < bestD) { bestD = d; best = cand; }
        }
        rx = (rx / 2) | 0; ry = (ry / 2) | 0;
      }
      nn[p] = best;
      bestDist[p] = bestD;
    }

    /* 重建：**胜者通吃**（复制距离最小的那块的真实像素），不做加权平均。
       为什么：平均等于低通滤波，会把草地/岩石这类高频纹理平均成平板灰 ——
       v0.2 实测的"平板灰"故障正是平均造成的。复制的代价是偶发块状重复，
       但那至少是真实纹理，比糊成一片更接近可用。 */
    const outDist = new Float32Array(w * h);
    const valR = new Float32Array(w * h), valG = new Float32Array(w * h), valB = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) outDist[i] = Infinity;

    for (const t of holes) {
      const tx = t % W1, ty = (t / W1) | 0;
      const q = nn[t], qx = q % W1, qy = (q / W1) | 0;
      const dt = bestDist[t];
      for (let dy = -pr; dy <= pr; dy++) {
        const py = ty + dy; if (py < 0 || py >= h) continue;
        for (let dx = -pr; dx <= pr; dx++) {
          const px = tx + dx; if (px < 0 || px >= w) continue;
          const pi = py * w + px;
          if (!mask[pi]) continue;                  // 只改洞内
          if (dt >= outDist[pi]) continue;
          const si = ((qy + dy) * w + (qx + dx)) * 3;
          outDist[pi] = dt;
          valR[pi] = cur[si]; valG[pi] = cur[si + 1]; valB[pi] = cur[si + 2];
        }
      }
    }
    for (const i of holes) {
      if (outDist[i] < Infinity) {
        cur[i * 3] = valR[i]; cur[i * 3 + 1] = valG[i]; cur[i * 3 + 2] = valB[i];
      }
    }

    /* 边界柔化：只对"洞边缘 1px"做 3×3 平均，避免补丁边界出现硬接缝。
       洞内部保持通吃结果，绝不做全局平滑。 */
    smoothHoleEdge(cur, mask, w, h);
  }
  return cur;
}


/** 仅柔化洞的边界一圈，内部纹理不动 */
function smoothHoleEdge(cur, mask, w, h) {
  const snap = Float32Array.from(cur);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      // 谁是边界：4 邻域里有非洞像素
      const isEdge = !mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w];
      if (!isEdge) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const j = (y + dy) * w + (x + dx);
          r += snap[j * 3]; g += snap[j * 3 + 1]; b += snap[j * 3 + 2]; n++;
        }
      }
      cur[i * 3] = r / n; cur[i * 3 + 1] = g / n; cur[i * 3 + 2] = b / n;
    }
  }
}

/* ---------- 对外入口 ---------- */

/**
 * 多尺度 PatchMatch 修复
 * @param {Uint8ClampedArray} data RGBA
 * @param {number} w
 * @param {number} h
 * @param {Uint8Array} mask 1 = 待修复
 * @param {{quality?: 'fast'|'standard'|'fine', patch?: number, onProgress?: (p:number,label:string)=>void}} opts
 * @returns {Uint8ClampedArray} 新的 RGBA（原 data 不被修改）
 */
export function inpaint(data, w, h, mask, opts = {}) {
  const quality = opts.quality || 'standard';
  const CFG = {
    fast:     { iters: 2, pr: 3, minSide: 48 },
    standard: { iters: 3, pr: 3, minSide: 48 },
    fine:     { iters: 5, pr: 4, minSide: 40 },
  }[quality] || { iters: 3, pr: 3, minSide: 48 };

  const pr = opts.patch || CFG.pr;
  const onProgress = opts.onProgress || (() => {});
  // 确定性随机，保证同输入同输出（便于回归测试）
  let seed = 0x9e3779b9;
  const rnd = () => {
    seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
    return ((seed >>> 0) % 1000000) / 1000000;
  };

  // 构建金字塔
  const pyr = [{ img: toRGB(data, w, h), mask, w, h }];
  let lv = pyr[0];
  while (lv.w > CFG.minSide * 2 && lv.h > CFG.minSide * 2) {
    lv = downsample(lv.img, lv.mask, lv.w, lv.h);
    pyr.push(lv);
  }

  onProgress(0.05, `金字塔 ${pyr.length} 层`);

  // 从最粗层向上
  let acc = null;
  for (let k = pyr.length - 1; k >= 0; k--) {
    const L = pyr[k];
    let img;
    if (!acc) {
      img = seedFill(L.img, L.mask, L.w, L.h);
    } else {
      const up = upsample(acc.img, L.mask, acc.w, acc.h, L.w, L.h);
      img = up.img;
      // 用本层已知像素覆盖（上采样会轻微模糊已知区）
      for (let i = 0; i < L.w * L.h; i++) {
        if (!L.mask[i]) {
          img[i * 3] = L.img[i * 3]; img[i * 3 + 1] = L.img[i * 3 + 1]; img[i * 3 + 2] = L.img[i * 3 + 2];
        }
      }
    }
    const iters = k === 0 ? CFG.iters : Math.max(2, CFG.iters - 1);
    acc = { img: patchMatchLevel(img, L.mask, L.w, L.h, pr, iters, rnd), w: L.w, h: L.h };
    onProgress(0.1 + 0.85 * (pyr.length - k) / pyr.length, `第 ${pyr.length - k}/${pyr.length} 层`);
  }

  // 贴回：只替换 mask=1 的像素
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < w * h; i++) {
    if (!mask[i]) continue;
    const j = i * 4, s = i * 3;
    out[j] = acc.img[s]; out[j + 1] = acc.img[s + 1]; out[j + 2] = acc.img[s + 2];
    out[j + 3] = 255;
  }
  onProgress(1, '完成');
  return out;
}

/**
 * 根据矩形列表生成 mask（可外扩、可羽化）
 * @param {number} w
 * @param {number} h
 * @param {Array<{x:number,y:number,w:number,h:number}>} rects
 * @param {{grow?: number}} opts
 */
export function maskFromRects(w, h, rects, opts = {}) {
  const grow = opts.grow ?? 0;
  const mask = new Uint8Array(w * h);
  for (const r of rects) {
    const x0 = Math.max(0, Math.floor(r.x) - grow);
    const y0 = Math.max(0, Math.floor(r.y) - grow);
    const x1 = Math.min(w - 1, Math.ceil(r.x + r.w) + grow);
    const y1 = Math.min(h - 1, Math.ceil(r.y + r.h) + grow);
    for (let y = y0; y <= y1; y++) {
      const row = y * w;
      for (let x = x0; x <= x1; x++) mask[row + x] = 1;
    }
  }
  return mask;
}

/** 粗算 mask 内像素数，用于给用户预估耗时 */
export function countMask(mask) {
  let n = 0;
  for (let i = 0; i < mask.length; i++) n += mask[i] ? 1 : 0;
  return n;
}

/**
 * 局部修复：只在矩形外接框 + 边距范围内运算，避免整图跑金字塔。
 * 这是"复杂大图也能秒级"的关键 —— 4000×3000 的图只处理 600×400 的窗口。
 */
export function inpaintMasked(data, w, h, fullMask, opts = {}) {
  const margin = opts.margin ?? 96;
  const onProgress = opts.onProgress || (() => {});
  // 求 mask 外接框
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (!fullMask[row + x]) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) return data;

  const bx0 = Math.max(0, x0 - margin), by0 = Math.max(0, y0 - margin);
  const bx1 = Math.min(w, x1 + 1 + margin), by1 = Math.min(h, y1 + 1 + margin);
  const bw = bx1 - bx0, bh = by1 - by0;

  const crop = new Uint8ClampedArray(bw * bh * 4);
  for (let y = 0; y < bh; y++) {
    const src = ((by0 + y) * w + bx0) * 4;
    crop.set(data.subarray(src, src + bw * 4), y * bw * 4);
  }
  const localMask = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    const src = (by0 + y) * w + bx0;
    localMask.set(fullMask.subarray(src, src + bw), y * bw);
  }

  onProgress(0.02, `处理窗口 ${bw}×${bh}`);
  const fixed = inpaint(crop, bw, bh, localMask, { ...opts, onProgress: (p, l) => onProgress(0.02 + p * 0.96, l) });

  const out = new Uint8ClampedArray(data);
  for (let y = 0; y < bh; y++) {
    const dst = ((by0 + y) * w + bx0) * 4;
    out.set(fixed.subarray(y * bw * 4, (y + 1) * bw * 4), dst);
  }
  onProgress(1, '完成');
  return out;
}

/**
 * 矩形模式：填满整个矩形（适合整块遮挡、纯色底、小碎块）
 */
export function inpaintRegion(data, w, h, rects, opts = {}) {
  if (!rects.length) return data;
  const grow = opts.grow ?? 2;
  const mask = maskFromRects(w, h, rects, { grow });
  return inpaintMasked(data, w, h, mask, opts);
}

/* ---------- 框内前景（艺术字 / 碎块）自动检测 ---------- */

/** 可分离盒式模糊（滑动窗口，O(n)） */
function boxBlur(img, w, h, r) {
  const tmp = new Float32Array(img.length);
  const out = new Float32Array(img.length);
  const win = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const xx = Math.min(w - 1, Math.max(0, k));
        sum += img[(row + xx) * 3 + c];
      }
      for (let x = 0; x < w; x++) {
        tmp[(row + x) * 3 + c] = sum / win;
        const xa = Math.min(w - 1, Math.max(0, x - r));
        const xb = Math.min(w - 1, Math.max(0, x + r + 1));
        sum += img[(row + xb) * 3 + c] - img[(row + xa) * 3 + c];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) {
        const yy = Math.min(h - 1, Math.max(0, k));
        sum += tmp[(yy * w + x) * 3 + c];
      }
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 3 + c] = sum / win;
        const ya = Math.min(h - 1, Math.max(0, y - r));
        const yb = Math.min(h - 1, Math.max(0, y + r + 1));
        sum += tmp[(yb * w + x) * 3 + c] - tmp[(ya * w + x) * 3 + c];
      }
    }
  }
  return out;
}

/** Otsu 阈值（0..255 直方图） */
function otsu(hist, total) {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = -1, thr = 128;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (wF <= 0) break;
    sumB += t * hist[t];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) { best = between; thr = t; }
  }
  return thr;
}

/**
 * 在矩形内自动检测「与背景显著不同」的前景（艺术字笔画、贴图、碎块）。
 * 思路：大半径模糊估计背景 → 色差图 → Otsu 分割 → 连通域去噪 → 外扩。
 * 返回**全图尺寸** mask。
 *
 * 为什么需要它：整块矩形填充等于让算法凭空补出一整片结构（实测会糊成平板），
 * 而艺术字真正要补的只有笔画本身 —— mask 越贴合，修复质量越高。
 *
 * @param {Uint8ClampedArray} data RGBA 全图
 * @param {{x:number,y:number,w:number,h:number}} rect 用户框选
 * @param {{sensitivity?:number, grow?:number}} opts sensitivity 越大抓得越多（默认 1）
 */
export function detectMask(data, w, h, rect, opts = {}) {
  const pad = 12;
  const x0 = Math.max(0, Math.floor(rect.x) - pad);
  const y0 = Math.max(0, Math.floor(rect.y) - pad);
  const x1 = Math.min(w, Math.ceil(rect.x + rect.w) + pad);
  const y1 = Math.min(h, Math.ceil(rect.y + rect.h) + pad);
  const bw = x1 - x0, bh = y1 - y0;
  const mask = new Uint8Array(w * h);
  if (bw < 4 || bh < 4) return mask;

  const crop = new Float32Array(bw * bh * 3);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const si = ((y0 + y) * w + (x0 + x)) * 4;
      const di = (y * bw + x) * 3;
      crop[di] = data[si]; crop[di + 1] = data[si + 1]; crop[di + 2] = data[si + 2];
    }
  }

  const r = Math.max(3, Math.min(24, Math.round(Math.min(rect.w, rect.h) / 5)));
  const bg = boxBlur(crop, bw, bh, r);

  const diff = new Float32Array(bw * bh);
  for (let i = 0; i < bw * bh; i++) {
    const a = crop[i * 3] - bg[i * 3], b = crop[i * 3 + 1] - bg[i * 3 + 1], c = crop[i * 3 + 2] - bg[i * 3 + 2];
    diff[i] = Math.sqrt(a * a + b * b + c * c);
  }

  // 只用框内区域统计阈值
  const hist = new Float32Array(256);
  let total = 0;
  const bx0 = Math.floor(rect.x) - x0, by0 = Math.floor(rect.y) - y0;
  const bx1 = bx0 + Math.floor(rect.w), by1 = by0 + Math.floor(rect.h);
  for (let y = Math.max(0, by0); y < Math.min(bh, by1); y++) {
    for (let x = Math.max(0, bx0); x < Math.min(bw, bx1); x++) {
      hist[Math.min(255, Math.round(diff[y * bw + x]))]++;
      total++;
    }
  }
  if (!total) return mask;

  let mean = 0;
  for (let i = 0; i < 256; i++) mean += i * hist[i];
  mean /= total;

  let thr = otsu(hist, total);
  thr = Math.max(thr, mean * 1.6);
  const sens = opts.sensitivity ?? 1;
  thr = thr / Math.max(0.3, sens);

  /* 先宽后精：低阈值先拿到高召回的候选，再用「文字主色」过滤提高精确度。
     艺术字通常是 2~4 种纯色（填充色 / 描边色 / 投影），
     按主色过滤能剔除被误判进来的背景高频纹理。 */
  const bin = new Uint8Array(bw * bh);
  for (let i = 0; i < bw * bh; i++) bin[i] = diff[i] >= thr ? 1 : 0;

  if (opts.colorRefine !== false) {
    // 统计候选像素的量化颜色（5bit/通道）
    const chist = new Map();
    for (let i = 0; i < bw * bh; i++) {
      if (!bin[i]) continue;
      const k = ((crop[i * 3] >> 3) << 10) | ((crop[i * 3 + 1] >> 3) << 5) | (crop[i * 3 + 2] >> 3);
      chist.set(k, (chist.get(k) || 0) + 1);
    }
    const top = [...chist.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(e => e[0]);
    if (top.length) {
      const tol = (opts.colorTol ?? 40) ** 2;
      for (let i = 0; i < bw * bh; i++) {
        if (!bin[i]) continue;
        const r = crop[i * 3] >> 3, g = crop[i * 3 + 1] >> 3, b = crop[i * 3 + 2] >> 3;
        let ok = false;
        for (const k of top) {
          const dr = (r - (k >> 10)) * 8, dg = (g - ((k >> 5) & 31)) * 8, db = (b - (k & 31)) * 8;
          if (dr * dr + dg * dg + db * db <= tol) { ok = true; break; }
        }
        if (!ok) bin[i] = 0;
      }
    }
  }

  // 闭运算吃掉针孔
  const closed = dilate(bin, bw, bh, 1);

  // 连通域过滤：面积 < 8 的丢弃
  const seen = new Uint8Array(bw * bh);
  const keep = new Uint8Array(bw * bh);
  const stack = [];
  for (let i = 0; i < bw * bh; i++) {
    if (!closed[i] || seen[i]) continue;
    stack.length = 0; stack.push(i); seen[i] = 1;
    let area = 0;
    const comp = [];
    while (stack.length) {
      const p = stack.pop(); comp.push(p); area++;
      const px = p % bw, py = (p / bw) | 0;
      if (px > 0) { const q = p - 1; if (closed[q] && !seen[q]) { seen[q] = 1; stack.push(q); } }
      if (px < bw - 1) { const q = p + 1; if (closed[q] && !seen[q]) { seen[q] = 1; stack.push(q); } }
      if (py > 0) { const q = p - bw; if (closed[q] && !seen[q]) { seen[q] = 1; stack.push(q); } }
      if (py < bh - 1) { const q = p + bw; if (closed[q] && !seen[q]) { seen[q] = 1; stack.push(q); } }
    }
    if (area >= 8) for (const p of comp) keep[p] = 1;
  }

  // 腐蚀回 1px，恢复笔画原有宽度
  const eroded = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const i = y * bw + x;
      if (!keep[i]) continue;
      let all = 1;
      if (x > 0 && !keep[i - 1]) all = 0;
      else if (x < bw - 1 && !keep[i + 1]) all = 0;
      else if (y > 0 && !keep[i - bw]) all = 0;
      else if (y < bh - 1 && !keep[i + bw]) all = 0;
      eroded[i] = all;
    }
  }

  const grow = opts.grow ?? 2;
  const finalLocal = dilate(eroded, bw, bh, grow);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      if (finalLocal[y * bw + x]) mask[(y0 + y) * w + (x0 + x)] = 1;
    }
  }
  return mask;
}
