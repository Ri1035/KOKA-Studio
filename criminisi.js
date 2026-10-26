/* Criminisi 样例填充（exemplar-based inpainting）
 *
 * 为什么不用全局 PatchMatch：
 *   PatchMatch 靠"洞内当前值"参与匹配（EM 思路），洞内权重一低就退化成随机匹配，
 *   逐像素"胜者通吃"又会在补丁边界产生拼贴块。实测（v0.3）在草地/岩石上得到成片灰块。
 *
 * Criminisi 的思路不同，也是它适合"去文字"的原因：
 *   ① 只在**洞边界**上选一个优先级最高的位置（置信度 × 等照度强度）；
 *   ② 从**完全已知**的区域里找一块最相似的方块，整块贴进去；
 *   ③ 更新置信度，边界向内推进（洋葱剥皮）。
 *   由于每次贴的是连续的真实纹理块，且粘贴位置紧邻已知区域，
 *   结果天然连续，不会出现逐像素拼贴的碎块感。
 *
 * 复杂度控制：候选先用 5 点粗筛（步长随洞尺寸自适应），再对前 N 名做全块 SSD。
 */

/** 置信度 + 优先级 + 整块复制 */
export function criminisiFill(img, mask, w, h, opts = {}) {
  const pr = opts.patch ?? 4;                 // 半径：9×9
  const sz = pr * 2 + 1;
  const cur = Float32Array.from(img);
  const conf = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) conf[i] = mask[i] ? 0 : 1;

  // 源块合法性：块内不能有洞
  const srcOK = new Uint8Array(w * h);
  {
    // 先算洞的膨胀，膨胀半径 = pr → 中心在膨胀外的块必然全已知
    const blocked = dilateBinary(mask, w, h, pr);
    for (let i = 0; i < w * h; i++) srcOK[i] = blocked[i] ? 0 : 1;
  }

  // 候选源中心（预筛，含边界余量）
  const cands = [];
  for (let y = pr; y < h - pr; y++) {
    for (let x = pr; x < w - pr; x++) {
      if (srcOK[y * w + x]) cands.push(y * w + x);
    }
  }
  if (!cands.length) return cur;

  // 灰色度图（用于算等照度）
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = 0.299 * cur[i * 3] + 0.587 * cur[i * 3 + 1] + 0.114 * cur[i * 3 + 2];
  }

  let remaining = 0;
  for (let i = 0; i < w * h; i++) if (mask[i]) remaining++;

  const coarseStep = Math.max(1, Math.round(Math.sqrt(remaining) / 28));
  const TOPN = 14;

  const inb = (x, y) => x >= pr && y >= pr && x < w - pr && y < h - pr;

  function coarseDist(p, q) {
    // 5 点粗筛：中心 + 四角
    const px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0;
    let d = 0;
    for (const [dx, dy, wgt] of [[0, 0, 3], [-pr, -pr, 1], [pr, -pr, 1], [-pr, pr, 1], [pr, pr, 1]]) {
      const ti = (py + dy) * w + (px + dx), si = (qy + dy) * w + (qx + dx);
      if (mask[ti]) continue;                   // 只比已知像素
      const a = cur[ti * 3] - cur[si * 3], b = cur[ti * 3 + 1] - cur[si * 3 + 1], c = cur[ti * 3 + 2] - cur[si * 3 + 2];
      d += wgt * (a * a + b * b + c * c);
    }
    return d;
  }

  function fullDist(p, q) {
    const px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0;
    let d = 0, n = 0;
    for (let dy = -pr; dy <= pr; dy++) {
      const tr = (py + dy) * w + px, sr = (qy + dy) * w + qx;
      for (let dx = -pr; dx <= pr; dx++) {
        const ti = tr + dx;
        if (mask[ti]) continue;                 // 只比已知像素
        const si = sr + dx;
        const a = cur[ti * 3] - cur[si * 3], b = cur[ti * 3 + 1] - cur[si * 3 + 1], c = cur[ti * 3 + 2] - cur[si * 3 + 2];
        d += a * a + b * b + c * c; n++;
      }
    }
    return n ? d / n : Infinity;
  }

  let guard = 0;
  const maxSteps = remaining * 2 + 1000;

  while (remaining > 0 && guard++ < maxSteps) {
    /* ---- 1. 找填充前沿（洞内且有已知邻居）---- */
    const front = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        if (!mask[i]) continue;
        if (!mask[i - 1] || !mask[i + 1] || !mask[i - w] || !mask[i + w]) front.push(i);
      }
    }
    if (!front.length) break;

    /* ---- 2. 算优先级 P = C × D ---- */
    let bestP = -1, bp = -1;
    for (const p of front) {
      const px = p % w, py = (p / w) | 0;
      if (!inb(px, py)) continue;

      // 置信度项
      let cs = 0;
      for (let dy = -pr; dy <= pr; dy++) {
        const r0 = (py + dy) * w + px;
        for (let dx = -pr; dx <= pr; dx++) cs += conf[r0 + dx];
      }
      const C = cs / (sz * sz);

      // 数据项：等照度与法线的点积
      const gx = (gray[p + 1] !== undefined && !mask[p + 1] && !mask[p - 1])
        ? (gray[p + 1] - gray[p - 1]) : 0;
      const gy = (!mask[p + w] && !mask[p - w]) ? (gray[p + w] - gray[p - w]) : 0;
      // 法线：由 mask 梯度近似（未填充为 1，已填充为 0）
      const nx = (mask[p + 1] ? 0 : 1) - (mask[p - 1] ? 0 : 1);
      const ny = (mask[p + w] ? 0 : 1) - (mask[p - w] ? 0 : 1);
      const nl = Math.hypot(nx, ny) || 1;
      // isophote 垂直于梯度
      const D = Math.abs((-gy) * (nx / nl) + (gx) * (ny / nl)) / 255;

      const P = C * (0.001 + D) * 1000;         // D 通常很小，放大以免被 C 完全压制
      if (P > bestP) { bestP = P; bp = p; }
    }
    if (bp < 0) break;
    const px = bp % w, py = (bp / w) | 0;

    /* ---- 3. 全图找最相似源块（先粗筛再精算）---- */
    const screen = [];
    for (let k = 0; k < cands.length; k += coarseStep) {
      const q = cands[k];
      const qx = q % w, qy = (q / w) | 0;
      if (Math.abs(qx - px) < 2 && Math.abs(qy - py) < 2) continue;
      screen.push([coarseDist(bp, q), q]);
    }
    // 补一个全量粗筛兜底（步长大时容易漏掉最优解，取粗筛前若干名的邻域再算）
    screen.sort((a, b) => a[0] - b[0]);
    let bq = -1, bd = Infinity;
    for (let k = 0; k < Math.min(TOPN, screen.length); k++) {
      const q = screen[k][1];
      const d = fullDist(bp, q);
      if (d < bd) { bd = d; bq = q; }
    }
    // 在最优候选附近做 ±coarseStep 邻域细化
    if (bq >= 0 && coarseStep > 1) {
      const qx = bq % w, qy = (bq / w) | 0;
      for (let dy = -coarseStep; dy <= coarseStep; dy++) {
        for (let dx = -coarseStep; dx <= coarseStep; dx++) {
          const nx2 = qx + dx, ny2 = qy + dy;
          if (!inb(nx2, ny2)) continue;
          const q2 = ny2 * w + nx2;
          if (!srcOK[q2]) continue;
          const d = fullDist(bp, q2);
          if (d < bd) { bd = d; bq = q2; }
        }
      }
    }
    if (bq < 0) { mask[bp] = 0; remaining--; continue; }

    /* ---- 4. 整块复制洞内像素 ---- */
    const qx = bq % w, qy = (bq / w) | 0;
    for (let dy = -pr; dy <= pr; dy++) {
      for (let dx = -pr; dx <= pr; dx++) {
        const ti = (py + dy) * w + (px + dx);
        if (!mask[ti]) continue;
        const si = (qy + dy) * w + (qx + dx);
        cur[ti * 3] = cur[si * 3];
        cur[ti * 3 + 1] = cur[si * 3 + 1];
        cur[ti * 3 + 2] = cur[si * 3 + 2];
        gray[ti] = 0.299 * cur[ti * 3] + 0.587 * cur[ti * 3 + 1] + 0.114 * cur[ti * 3 + 2];
        conf[ti] = conf[bp];                     // 继承置信度
        mask[ti] = 0;
        remaining--;
      }
    }
  }

  return cur;
}

/** 二值膨胀（分离实现，供本文件内部使用） */
function dilateBinary(mask, w, h, r) {
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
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
