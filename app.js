/* KOKA-Eraser · 交互层
 *
 * 图层模型：
 *   底图 S.data（RGBA）—— 只有它会参与"消除"运算
 *   贴纸 S.stickers    —— 独立图层，修复不会把它糊掉，导出时按 z 合成
 */
import { inpaintRegion, maskFromRects } from './inpaint.js';
import { lamaInpaint, loadLama, isLamaReady } from './lama.js';
import {
  SOURCES, fmtMB, hasCachedModel, getCachedSize,
  downloadModelToCache, downloadModelToDisk, importModelFile,
} from './model.js';
import {
  putAsset, getAllAssets, deleteAsset, kvSet, kvGet, putDirHandle,
} from './store.js';

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id' + Math.random().toString(36).slice(2));

const S = {
  name: 'image',
  data: null, orig: null, w: 0, h: 0,
  srcCanvas: null, origCanvas: null,
  tool: 'box',
  rects: [], sel: -1,
  stickers: [], selStk: -1,
  assets: new Map(),
  scale: 1, ox: 0, oy: 0,
  engine: 'ai',
  grow: 6,
  history: [], future: [],
  busy: false, showOrig: false,
  drag: null,
};

const view = $('#view');
const ctx = view.getContext('2d');
let dpr = Math.min(2, window.devicePixelRatio || 1);

/* ================= 视图 ================= */

function fitView() {
  const r = $('#stage').getBoundingClientRect();
  if (!S.w) return;
  const pad = 28;
  const s = Math.min((r.width - pad * 2) / S.w, (r.height - pad * 2) / S.h, 4);
  S.scale = s > 0 ? s : 1;
  S.ox = (r.width - S.w * S.scale) / 2;
  S.oy = (r.height - S.h * S.scale) / 2;
  draw();
}

function resize() {
  const r = $('#stage').getBoundingClientRect();
  dpr = Math.min(2, window.devicePixelRatio || 1);
  view.width = Math.max(1, Math.round(r.width * dpr));
  view.height = Math.max(1, Math.round(r.height * dpr));
  draw();
}

const toImg = ev => {
  const r = view.getBoundingClientRect();
  return { x: (ev.clientX - r.left - S.ox) / S.scale, y: (ev.clientY - r.top - S.oy) / S.scale };
};

let _pat = null, _patCell = 0;
function checker() {
  const cell = Math.max(4, Math.round(8 / S.scale));
  if (_pat && _patCell === cell) return _pat;
  const c = document.createElement('canvas');
  c.width = c.height = cell * 2;
  const x = c.getContext('2d');
  x.fillStyle = '#2a2d33'; x.fillRect(0, 0, cell * 2, cell * 2);
  x.fillStyle = '#24272c'; x.fillRect(0, 0, cell, cell); x.fillRect(cell, cell, cell, cell);
  _pat = ctx.createPattern(c, 'repeat');
  _patCell = cell;
  return _pat;
}

function drawSticker(c, s, img) {
  c.save();
  c.translate(s.x, s.y);
  c.rotate(s.rot);
  c.globalAlpha = s.opacity ?? 1;
  c.drawImage(img, -s.w / 2, -s.h / 2, s.w, s.h);
  c.restore();
}

function draw() {
  const cw = view.width / dpr, ch = view.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!S.w) return;

  ctx.save();
  ctx.translate(S.ox, S.oy);
  ctx.scale(S.scale, S.scale);
  ctx.fillStyle = checker();
  ctx.fillRect(0, 0, S.w, S.h);
  ctx.imageSmoothingEnabled = S.scale < 1;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(S.showOrig ? S.origCanvas : S.srcCanvas, 0, 0, S.w, S.h);

  if (!S.showOrig) {
    for (const s of S.stickers.slice().sort((a, b) => a.z - b.z)) {
      const a = S.assets.get(s.assetId);
      if (a && a.img && a.img.complete) drawSticker(ctx, s, a.img);
    }
  }

  ctx.strokeStyle = 'rgba(255,255,255,.14)';
  ctx.lineWidth = 1 / S.scale;
  ctx.strokeRect(0, 0, S.w, S.h);

  S.rects.forEach((r, i) => {
    const on = S.tool === 'box' && i === S.sel;
    ctx.fillStyle = on ? 'rgba(76,141,255,.16)' : 'rgba(76,141,255,.09)';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash(on ? [] : [6 / S.scale, 4 / S.scale]);
    ctx.lineWidth = (on ? 2 : 1.5) / S.scale;
    ctx.strokeStyle = on ? '#7aa9ff' : '#4c8dff';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.setLineDash([]);
    const fs = 12 / S.scale;
    ctx.font = `600 ${fs}px -apple-system,"PingFang SC",sans-serif`;
    const label = String(i + 1);
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = on ? '#7aa9ff' : '#4c8dff';
    ctx.fillRect(r.x, r.y - fs * 1.35, tw + fs * 0.6, fs * 1.35);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, r.x + fs * 0.3, r.y - fs * 0.32);
  });

  if (S.tool === 'sticker' && S.selStk >= 0) {
    const s = S.stickers[S.selStk];
    if (s) drawStickerFrame(ctx, s);
  }

  ctx.restore();
}

function drawStickerFrame(c, s) {
  const hw = s.w / 2, hh = s.h / 2;
  c.save();
  c.translate(s.x, s.y);
  c.rotate(s.rot);
  c.strokeStyle = '#7aa9ff';
  c.lineWidth = 1.6 / S.scale;
  c.setLineDash([5 / S.scale, 3 / S.scale]);
  c.strokeRect(-hw, -hh, s.w, s.h);
  c.setLineDash([]);
  const hs = 4.5 / S.scale;
  c.fillStyle = '#fff';
  c.strokeStyle = '#4c8dff';
  c.lineWidth = 1.4 / S.scale;
  for (const [hx, hy] of [[-hw, -hh], [hw, -hh], [-hw, hh], [hw, hh]]) {
    c.beginPath();
    c.rect(hx - hs, hy - hs, hs * 2, hs * 2);
    c.fill(); c.stroke();
  }
  const ry = -hh - 26 / S.scale;
  c.beginPath();
  c.moveTo(0, -hh); c.lineTo(0, ry);
  c.strokeStyle = '#7aa9ff'; c.lineWidth = 1.2 / S.scale; c.stroke();
  c.beginPath();
  c.arc(0, ry, 5 / S.scale, 0, Math.PI * 2);
  c.fillStyle = '#4c8dff'; c.fill();
  c.restore();
}

/* ================= 底图 ================= */

async function loadBitmapIntoState(bmp, name) {
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(bmp, 0, 0);
  S.data = new Uint8ClampedArray(x.getImageData(0, 0, c.width, c.height).data);
  S.orig = new Uint8ClampedArray(S.data);
  S.w = c.width; S.h = c.height;
  S.name = (name || 'image').replace(/\.[^.]+$/, '');
  S.srcCanvas = c;
  S.origCanvas = cloneCanvas(c);
  S.rects = []; S.sel = -1; S.selStk = -1;
  S.history = []; S.future = [];
  $('#empty').style.display = 'none';
  $('#info').textContent = `${S.w}×${S.h}`;
  fitView(); syncUI();
  scheduleSave();
}

async function loadFile(file) {
  if (!file || !/^image\//.test(file.type)) return;
  setBusy(true, '读取图片', 0);
  try {
    const bmp = await createImageBitmap(file);
    await loadBitmapIntoState(bmp, file.name);
  } catch (e) {
    alert('图片读取失败：' + (e.message || e));
  } finally { setBusy(false); }
}

function cloneCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  return c;
}

function repaint() {
  S.srcCanvas.getContext('2d', { willReadFrequently: true })
    .putImageData(new ImageData(S.data, S.w, S.h), 0, 0);
  draw();
}

/* ================= 素材库 ================= */

async function registerAsset(rec) {
  const url = URL.createObjectURL(rec.blob);
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { /* 解码失败也先登记 */ }
  S.assets.set(rec.id, { ...rec, url, img });
}

async function importFiles(files) {
  const list = Array.from(files).filter(f => /^image\//.test(f.type));
  if (!list.length) { alert('没有可用的图片文件'); return; }
  setBusy(true, '导入素材', 0);
  let i = 0;
  for (const f of list) {
    try {
      const bmp = await createImageBitmap(f);
      const rec = { id: uid(), name: f.name, w: bmp.width, h: bmp.height, blob: f };
      await putAsset(rec);
      await registerAsset(rec);
    } catch (e) {
      console.warn('素材导入失败', f.name, e);
    }
    i++;
    setBusy(true, `导入素材 ${i}/${list.length}`, i / list.length);
  }
  setBusy(false);
  renderAssets(); syncUI();
}

async function restoreAssets() {
  const rows = await getAllAssets();
  for (const r of rows) await registerAsset(r);
  renderAssets(); syncUI();
}

async function removeAsset(id) {
  await deleteAsset(id);
  const a = S.assets.get(id);
  if (a?.url) URL.revokeObjectURL(a.url);
  S.assets.delete(id);
  S.stickers = S.stickers.filter(s => s.assetId !== id);
  S.selStk = -1;
  renderAssets(); syncUI(); draw(); scheduleSave();
}

function renderAssets() {
  const host = $('#assets');
  host.innerHTML = '';
  const list = [...S.assets.values()];
  $('#assetCount').textContent = list.length ? list.length + ' 个' : '';
  for (const a of list) {
    const d = document.createElement('div');
    d.className = 'thumb';
    d.title = `${a.name}（${a.w}×${a.h}）点击添加为贴纸`;
    const im = document.createElement('img');
    im.src = a.url; im.alt = a.name;
    d.appendChild(im);
    const del = document.createElement('span');
    del.className = 'del'; del.textContent = '×';
    del.title = '从素材库删除';
    del.addEventListener('click', ev => { ev.stopPropagation(); removeAsset(a.id); });
    d.appendChild(del);
    d.addEventListener('click', () => addSticker(a.id));
    host.appendChild(d);
  }
  $('#assetTip').style.display = list.length ? 'none' : '';
}

function addSticker(assetId) {
  const a = S.assets.get(assetId);
  if (!a) return;
  if (!S.w) { alert('先打开一张底图，再把素材贴上去'); return; }
  const maxSide = Math.min(S.w, S.h) * 0.35;
  const k = Math.min(1, maxSide / Math.max(a.w, a.h));
  const s = {
    id: uid(), assetId,
    x: S.w / 2, y: S.h / 2,
    w: a.w * k, h: a.h * k, rot: 0, opacity: 1,
    z: S.stickers.length ? Math.max(...S.stickers.map(t => t.z)) + 1 : 1,
  };
  S.stickers.push(s);
  S.selStk = S.stickers.length - 1;
  if (S.tool !== 'sticker') setTool('sticker');
  syncUI(); draw(); scheduleSave();
}

/* ================= 命中测试 ================= */

function stickerLocal(s, px, py) {
  const dx = px - s.x, dy = py - s.y;
  const c = Math.cos(-s.rot), sn = Math.sin(-s.rot);
  return { x: dx * c - dy * sn, y: dx * sn + dy * c };
}

function hitSticker(p) {
  const sorted = S.stickers.map((s, i) => ({ s, i })).sort((a, b) => b.s.z - a.s.z);
  for (const { s, i } of sorted) {
    const l = stickerLocal(s, p.x, p.y);
    if (Math.abs(l.x) <= s.w / 2 && Math.abs(l.y) <= s.h / 2) return i;
  }
  return -1;
}

function hitHandle(s, p) {
  const l = stickerLocal(s, p.x, p.y);
  const tol = 9 / S.scale;
  const hw = s.w / 2, hh = s.h / 2;
  const ry = -hh - 26 / S.scale;
  if (Math.hypot(l.x, l.y - ry) <= tol + 2 / S.scale) return { kind: 'rotate' };
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    if (Math.hypot(l.x - sx * hw, l.y - sy * hh) <= tol) return { kind: 'scale', corner: [sx, sy] };
  }
  return null;
}

/* ================= 指针 ================= */

const keys = new Set();

view.addEventListener('wheel', e => {
  if (!S.w) return;
  e.preventDefault();
  const p = toImg(e);
  const ns = clamp(S.scale * (e.deltaY < 0 ? 1.12 : 1 / 1.12), 0.02, 32);
  S.ox -= p.x * (ns - S.scale);
  S.oy -= p.y * (ns - S.scale);
  S.scale = ns;
  draw();
}, { passive: false });

view.addEventListener('pointerdown', e => {
  if (!S.w || S.busy) return;
  view.setPointerCapture(e.pointerId);
  const p = toImg(e);

  if (e.button === 1 || e.button === 2 || keys.has(' ')) {
    S.drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, ox: S.ox, oy: S.oy };
    view.style.cursor = 'grabbing';
    return;
  }
  if (e.button !== 0) return;

  if (S.tool === 'sticker') {
    const cur = S.stickers[S.selStk];
    if (cur) {
      const h = hitHandle(cur, p);
      if (h) {
        const d0 = Math.hypot(p.x - cur.x, p.y - cur.y) || 1;
        S.drag = {
          mode: h.kind, idx: S.selStk, corner: h.corner || null,
          d0, w0: cur.w, h0: cur.h, rot0: cur.rot,
          a0: Math.atan2(p.y - cur.y, p.x - cur.x),
        };
        return;
      }
    }
    const hit = hitSticker(p);
    if (hit >= 0) {
      S.selStk = hit;
      const s = S.stickers[hit];
      s.z = Math.max(...S.stickers.map(t => t.z)) + 1;
      S.drag = { mode: 'smove', idx: hit, dx: p.x - s.x, dy: p.y - s.y };
      syncUI(); draw();
      return;
    }
    S.selStk = -1; syncUI(); draw();
    return;
  }

  const hit = S.rects.findIndex(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (hit >= 0) {
    S.sel = hit;
    const r = S.rects[hit];
    S.drag = { mode: 'rmove', idx: hit, dx: p.x - r.x, dy: p.y - r.y };
    syncUI(); draw();
    return;
  }
  S.sel = -1;
  S.drag = { mode: 'new', x0: clamp(p.x, 0, S.w), y0: clamp(p.y, 0, S.h), x1: 0, y1: 0 };
});

view.addEventListener('pointermove', e => {
  if (!S.w) return;
  const p = toImg(e);
  const d = S.drag;

  if (!d) {
    if (S.tool === 'sticker') {
      const cur = S.stickers[S.selStk];
      const h = cur ? hitHandle(cur, p) : null;
      view.style.cursor = h ? (h.kind === 'rotate' ? 'grab' : 'nwse-resize')
        : (hitSticker(p) >= 0 ? 'move' : 'default');
    } else {
      const hit = S.rects.some(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
      view.style.cursor = hit ? 'move' : 'crosshair';
    }
    return;
  }

  if (d.mode === 'pan') {
    S.ox = d.ox + (e.clientX - d.sx);
    S.oy = d.oy + (e.clientY - d.sy);
    draw();
  } else if (d.mode === 'new') {
    d.x1 = clamp(p.x, 0, S.w); d.y1 = clamp(p.y, 0, S.h);
    draw();
    const r = norm(d);
    ctx.save();
    ctx.translate(S.ox, S.oy); ctx.scale(S.scale, S.scale);
    ctx.setLineDash([6 / S.scale, 4 / S.scale]);
    ctx.lineWidth = 1.5 / S.scale;
    ctx.strokeStyle = '#7aa9ff';
    ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.restore();
  } else if (d.mode === 'rmove') {
    const r = S.rects[d.idx];
    r.x = clamp(p.x - d.dx, 0, S.w - r.w);
    r.y = clamp(p.y - d.dy, 0, S.h - r.h);
    draw();
  } else if (d.mode === 'smove') {
    const s = S.stickers[d.idx];
    s.x = clamp(p.x - d.dx, 0, S.w);
    s.y = clamp(p.y - d.dy, 0, S.h);
    draw();
  } else if (d.mode === 'scale') {
    const s = S.stickers[d.idx];
    const dist = Math.hypot(p.x - s.x, p.y - s.y);
    const k = clamp(dist / d.d0, 0.02, 40);
    s.w = clamp(d.w0 * k, 4, S.w * 4);
    s.h = clamp(d.h0 * k, 4, S.h * 4);
    draw();
  } else if (d.mode === 'rotate') {
    const s = S.stickers[d.idx];
    let a = Math.atan2(p.y - s.y, p.x - s.x) - d.a0 + d.rot0;
    if (e.shiftKey) a = Math.round(a / (Math.PI / 12)) * (Math.PI / 12);
    s.rot = a;
    draw();
  }
});

const norm = d => ({
  x: Math.min(d.x0, d.x1), y: Math.min(d.y0, d.y1),
  w: Math.abs(d.x1 - d.x0), h: Math.abs(d.y1 - d.y0),
});

view.addEventListener('pointerup', () => {
  const d = S.drag;
  S.drag = null;
  if (!d) return;
  if (d.mode === 'new') {
    const r = norm(d);
    if (r.w >= 4 && r.h >= 4) {
      S.rects.push({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
      S.sel = S.rects.length - 1;
    }
    syncUI(); draw();
  } else if (d.mode === 'rmove') {
    const r = S.rects[d.idx];
    r.x = Math.round(r.x); r.y = Math.round(r.y);
    syncUI();
  } else if (d.mode === 'smove' || d.mode === 'scale' || d.mode === 'rotate') {
    syncUI(); scheduleSave();
  }
});

view.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', e => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;
  if (e.key === ' ' && S.w) { keys.add(' '); e.preventDefault(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (S.tool === 'box' && S.sel >= 0 && !S.busy) {
      e.preventDefault();
      S.rects.splice(S.sel, 1); S.sel = -1; syncUI(); draw();
    } else if (S.tool === 'sticker' && S.selStk >= 0) {
      e.preventDefault();
      S.stickers.splice(S.selStk, 1); S.selStk = -1; syncUI(); draw(); scheduleSave();
    }
  }
  if (e.key === ']' && S.tool === 'sticker' && S.selStk >= 0 && S.stickers.length) {
    S.stickers[S.selStk].z = Math.max(...S.stickers.map(t => t.z)) + 1;
    draw(); scheduleSave();
  }
  if (e.key === '[' && S.tool === 'sticker' && S.selStk >= 0 && S.stickers.length) {
    S.stickers[S.selStk].z = Math.min(...S.stickers.map(t => t.z)) - 1;
    draw(); scheduleSave();
  }
});
window.addEventListener('keyup', e => keys.delete(' '));

/* ================= 拖放 / 粘贴 ================= */

const stage = $('#stage');
['dragenter', 'dragover'].forEach(t => stage.addEventListener(t, e => {
  e.preventDefault(); $('#drop').classList.add('on');
}));
['dragleave', 'drop'].forEach(t => stage.addEventListener(t, e => {
  e.preventDefault(); if (t === 'drop' || e.target === stage) $('#drop').classList.remove('on');
}));
stage.addEventListener('drop', e => {
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (f) loadFile(f);
});
window.addEventListener('paste', e => {
  const items = e.clipboardData && e.clipboardData.items;
  if (!items) return;
  for (const it of items) if (it.type.startsWith('image/')) { loadFile(it.getAsFile()); break; }
});

/* ================= 消除 ================= */

async function run() {
  if (!S.rects.length || S.busy) return;
  S.busy = true;
  pushHistory();
  setBusy(true, '准备中', 0);
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  const t0 = performance.now();
  const rects = S.rects.map(r => ({ ...r }));

  try {
    let out;
    if (S.engine === 'ai') {
      const mask = maskFromRects(S.w, S.h, rects, { grow: S.grow });
      out = await lamaInpaint(S.data, S.w, S.h, mask, {
        onProgress: (p, label) => setBusy(true, label, p * 0.95),
      });
    } else {
      out = inpaintRegion(S.data, S.w, S.h, rects, {
        quality: 'standard', grow: S.grow,
        onProgress: (p, label) => setBusy(true, label, p * 0.95),
      });
    }
    S.data = out;
    repaint();
    const ms = Math.round(performance.now() - t0);
    $('#info').textContent = `${S.w}×${S.h} · 已消除 ${rects.length} 处 · ${(ms / 1000).toFixed(1)}s`;
    S.rects = []; S.sel = -1;
    syncUI(); draw(); scheduleSave();
  } catch (e) {
    alert('消除失败：' + (e.message || e));
    console.error(e);
    S.rects = rects; syncUI(); draw();
  } finally {
    S.busy = false;
    setBusy(false);
  }
}

/* ================= 历史 ================= */

function snapshot() {
  return {
    data: new Uint8ClampedArray(S.data),
    rects: S.rects.map(r => ({ ...r })),
    stickers: S.stickers.map(s => ({ ...s })),
  };
}
function pushHistory() {
  S.history.push(snapshot());
  if (S.history.length > 6) S.history.shift();
  S.future.length = 0;
  syncUI();
}
function undo() {
  if (!S.history.length || S.busy) return;
  S.future.push(snapshot());
  const h = S.history.pop();
  S.data = h.data; S.rects = h.rects; S.stickers = h.stickers; S.sel = -1; S.selStk = -1;
  repaint(); syncUI(); scheduleSave();
}
function redo() {
  if (!S.future.length || S.busy) return;
  S.history.push(snapshot());
  const h = S.future.pop();
  S.data = h.data; S.rects = h.rects; S.stickers = h.stickers; S.sel = -1; S.selStk = -1;
  repaint(); syncUI(); scheduleSave();
}

/* ================= 持久化 ================= */

let _saveTimer = null;
function scheduleSave() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(saveDoc, 600);
}

async function saveDoc() {
  try {
    if (S.w && S.data) {
      const c = document.createElement('canvas');
      c.width = S.w; c.height = S.h;
      c.getContext('2d').putImageData(new ImageData(S.data, S.w, S.h), 0, 0);
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      if (blob) await kvSet('doc', { name: S.name, w: S.w, h: S.h, blob });
    }
    await kvSet('stickers', S.stickers);
    await kvSet('tool', S.tool);
  } catch (e) { console.warn('保存失败', e); }
}

async function restoreDoc() {
  try {
    const doc = await kvGet('doc');
    if (doc?.blob) {
      const bmp = await createImageBitmap(doc.blob);
      await loadBitmapIntoState(bmp, doc.name || 'restored');
    }
    const stk = await kvGet('stickers');
    if (Array.isArray(stk)) S.stickers = stk;
    const tool = await kvGet('tool');
    if (tool === 'sticker' || tool === 'box') setTool(tool);
    syncUI(); draw();
  } catch (e) { console.warn('恢复失败', e); }
}

/* ================= 导出（合成贴纸） ================= */

function exportPNG() {
  if (!S.w) return;
  const c = document.createElement('canvas');
  c.width = S.w; c.height = S.h;
  const g = c.getContext('2d');
  g.putImageData(new ImageData(new Uint8ClampedArray(S.data), S.w, S.h), 0, 0);
  for (const s of S.stickers.slice().sort((a, b) => a.z - b.z)) {
    const a = S.assets.get(s.assetId);
    if (a && a.img && a.img.complete) drawSticker(g, s, a.img);
  }
  c.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `${S.name}-clean.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
}

/* ================= UI ================= */

function setTool(t) {
  S.tool = t;
  $$('#toolSeg button').forEach(b => b.classList.toggle('on', b.dataset.t === t));
  $('#boxPanel').style.display = t === 'box' ? '' : 'none';
  $('#stickerPanel').style.display = t === 'sticker' ? '' : 'none';
  $('#toolDesc').textContent = t === 'box'
    ? '在图上拖出矩形，框住要消除的内容。'
    : '点素材缩略图添加贴纸；拖拽移动、角点缩放、顶部手柄旋转。';
  view.style.cursor = t === 'box' ? 'crosshair' : 'default';
  syncUI(); draw();
}

function syncUI() {
  const rh = $('#rects');
  const rempty = $('#rectEmpty');
  rh.querySelectorAll('.row-item').forEach(n => n.remove());
  $('#rectCount').textContent = S.rects.length ? S.rects.length + ' 处' : '';
  if (!S.rects.length) { if (rempty) rempty.style.display = ''; }
  else {
    if (rempty) rempty.style.display = 'none';
    S.rects.forEach((r, i) => {
      const d = document.createElement('div');
      d.className = 'row-item' + (i === S.sel ? ' on' : '');
      d.innerHTML = `<span class="idx">${i + 1}</span><span class="sz">${r.w}×${r.h}</span><span class="x">删除</span>`;
      d.addEventListener('click', ev => {
        if (ev.target.classList.contains('x')) { S.rects.splice(i, 1); S.sel = -1; }
        else { S.sel = i; setTool('box'); }
        syncUI(); draw();
      });
      rh.appendChild(d);
    });
  }

  const sh = $('#stickers');
  const sempty = $('#stkEmpty');
  sh.querySelectorAll('.row-item').forEach(n => n.remove());
  $('#stkCount').textContent = S.stickers.length ? S.stickers.length + ' 层' : '';
  if (!S.stickers.length) { if (sempty) sempty.style.display = ''; }
  else {
    if (sempty) sempty.style.display = 'none';
    S.stickers.slice().sort((a, b) => b.z - a.z).forEach(s => {
      const i = S.stickers.indexOf(s);
      const a = S.assets.get(s.assetId);
      const d = document.createElement('div');
      d.className = 'row-item' + (i === S.selStk ? ' on' : '');
      d.innerHTML = `<span class="idx">${s.z}</span><span class="sz">${a ? a.name : '（素材缺失）'}</span><span class="x">删除</span>`;
      d.addEventListener('click', ev => {
        if (ev.target.classList.contains('x')) { S.stickers.splice(i, 1); S.selStk = -1; }
        else { S.selStk = i; if (S.tool !== 'sticker') setTool('sticker'); }
        syncUI(); draw(); scheduleSave();
      });
      sh.appendChild(d);
    });
  }

  $('#undoBtn').disabled = !S.history.length;
  $('#redoBtn').disabled = !S.future.length;
  $('#run').disabled = !S.rects.length || S.busy;
  $('#saveBtn').disabled = !S.w;
  $('#compareBtn').disabled = !S.w;

  if (S.rects.length) {
    const area = S.rects.reduce((a, r) => a + r.w * r.h, 0);
    const est = S.engine === 'ai' ? Math.max(18, area / 20000) : Math.max(0.2, area / 100000 * 1.7);
    $('#runHint').textContent = S.engine === 'ai'
      ? `选中 ${S.rects.length} 处 · ${area.toLocaleString()} 像素 · AI 约 ${est.toFixed(0)} 秒${isLamaReady() ? '' : '（含首次下载）'}`
      : `选中 ${S.rects.length} 处 · ${area.toLocaleString()} 像素 · 约 ${est < 1 ? '<1' : est.toFixed(1)} 秒`;
  } else {
    $('#runHint').textContent = '';
  }
}

function setBusy(on, text, p) {
  $('#busy').style.display = on ? 'flex' : 'none';
  if (text) $('#busyText').textContent = text;
  const bar = $('#busy .bar i');
  if (bar) bar.style.width = on ? Math.round((p ?? 0) * 100) + '%' : '0%';
}

/* ================= 模型弹层 ================= */

async function refreshModelStatus() {
  const ok = await hasCachedModel();
  const size = ok ? await getCachedSize() : 0;
  $('#mStatus').textContent = ok ? '已缓存（推理直接用）' : '未下载';
  $('#mSize').textContent = ok && size ? fmtMB(size) : (ok ? '—' : '0');
  $('#mSource').textContent = ok ? '本地缓存' : '—';
  const host = $('#mSources');
  if (!host.dataset.ready) {
    host.innerHTML = '';
    for (const s of SOURCES) {
      const d = document.createElement('div');
      d.className = 'src';
      d.innerHTML = `<span class="nm">${s.label}</span><span class="st" data-src="${s.id}">待用</span>`;
      host.appendChild(d);
    }
    host.dataset.ready = '1';
  }
  return ok;
}

const mlog = m => { $('#mLog').textContent = m; };
function mbar(p) {
  const b = $('#mBar');
  if (p == null) { b.classList.remove('on'); b.querySelector('i').style.width = '0%'; return; }
  b.classList.add('on');
  b.querySelector('i').style.width = Math.round(p * 100) + '%';
}
function setSrcState(id, text, cls) {
  const el = $(`#mSources .st[data-src="${id}"]`);
  if (el) { el.textContent = text; el.className = 'st ' + (cls || ''); }
}

let _modelBusy = false;
async function withModelBusy(fn) {
  if (_modelBusy) return;
  _modelBusy = true;
  $$('#modal button').forEach(b => b.disabled = true);
  try { await fn(); }
  catch (e) { mlog('失败：' + (e.message || e)); mbar(null); }
  finally {
    _modelBusy = false;
    $$('#modal button').forEach(b => b.disabled = false);
    refreshModelStatus();
  }
}

/* ================= 绑定 ================= */

$('#openBtn').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', e => {
  if (e.target.files[0]) loadFile(e.target.files[0]);
  e.target.value = '';
});
$('#run').addEventListener('click', run);
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);
$('#saveBtn').addEventListener('click', exportPNG);

$('#grow').addEventListener('input', e => {
  S.grow = +e.target.value;
  $('#growV').textContent = S.grow + 'px';
});
$('#engine').addEventListener('change', e => { S.engine = e.target.value; syncUI(); });

$$('#toolSeg button').forEach(b => b.addEventListener('click', () => setTool(b.dataset.t)));

$('#pickImgs').addEventListener('click', () => $('#assetFiles').click());
$('#assetFiles').addEventListener('change', e => {
  importFiles(e.target.files); e.target.value = '';
});

$('#pickDir').addEventListener('click', async () => {
  if (window.showDirectoryPicker) {
    try {
      const dir = await window.showDirectoryPicker({ mode: 'read' });
      await putDirHandle(dir);
      setBusy(true, '扫描文件夹', 0);
      const files = [];
      for await (const [, handle] of dir.entries()) {
        if (handle.kind !== 'file') continue;
        if (!/^image\//.test(handle.type || '') && !/\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(handle.name)) continue;
        try { files.push(await handle.getFile()); } catch { /* 跳过 */ }
      }
      setBusy(false);
      if (!files.length) { alert('这个文件夹里没有图片'); return; }
      await importFiles(files);
    } catch (e) {
      setBusy(false);
      if (e?.name !== 'AbortError') alert('读取文件夹失败：' + (e.message || e));
    }
  } else {
    $('#assetDir').click();
  }
});
$('#assetDir').addEventListener('change', e => {
  importFiles(e.target.files); e.target.value = '';
});

$('#compareBtn').addEventListener('pointerdown', e => { e.preventDefault(); S.showOrig = true; draw(); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(t =>
  $('#compareBtn').addEventListener(t, () => { S.showOrig = false; draw(); }));

$('#modelBtn').addEventListener('click', async () => {
  $('#modal').classList.add('on');
  await refreshModelStatus();
  mlog('不需要先放图片，可以直接下载。');
});
$('#modalX').addEventListener('click', () => $('#modal').classList.remove('on'));
$('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#modal').classList.remove('on'); });

$('#mCache').addEventListener('click', () => withModelBusy(async () => {
  $$('#mSources .st').forEach(el => { el.textContent = '待用'; el.className = 'st'; });
  mbar(0);
  mlog('开始下载…');
  const r = await downloadModelToCache({
    onSource: src => { $('#mSource').textContent = src.label; setSrcState(src.id, '下载中…'); },
    onProgress: (p, got, tot, src) => {
      mbar(p);
      mlog(`下载中 ${fmtMB(got)} / ${fmtMB(tot)}（${src.label}）`);
    },
  });
  mbar(1);
  setSrcState(r.source.id, '完成', 'ok');
  mlog(`已存入浏览器缓存（${fmtMB(r.bytes.byteLength)}），来源：${r.source.label}`);
}));

$('#mDisk').addEventListener('click', () => withModelBusy(async () => {
  mbar(0);
  mlog('开始下载（完成后会自动保存到磁盘）…');
  await downloadModelToDisk({
    onSource: src => { $('#mSource').textContent = src.label; setSrcState(src.id, '下载中…'); },
    onProgress: (p, got, tot, src) => { mbar(p); mlog(`下载中 ${fmtMB(got)} / ${fmtMB(tot)}（${src.label}）`); },
  });
  mbar(1);
  mlog('已开始保存到磁盘，同时写入了浏览器缓存。');
}));

$('#mImport').addEventListener('click', () => $('#modelFile').click());
$('#modelFile').addEventListener('change', e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  withModelBusy(async () => {
    mbar(0);
    mlog('读取本地模型…');
    await importModelFile(f, { onProgress: p => mbar(p) });
    mbar(1);
    mlog(`已导入并缓存（${fmtMB(f.size)}）`);
  });
});

window.addEventListener('resize', resize);

/* ================= 启动 ================= */

(async function init() {
  resize(); draw(); setTool('box'); syncUI();
  await restoreAssets();
  await restoreDoc();
  await refreshModelStatus();
})();

window.__eraser = { S, loadFile, run, draw, fitView, setTool, addSticker, exportPNG, importFiles };
