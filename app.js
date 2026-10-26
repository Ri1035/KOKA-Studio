/* KOKA-Eraser · 交互层 */
import { inpaintRegion, maskFromRects } from './inpaint.js';
import { lamaInpaint, loadLama, isLamaReady } from './lama.js';

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));

const S = {
  name: 'image',
  data: null, orig: null, w: 0, h: 0,
  srcCanvas: null, origCanvas: null,
  rects: [], sel: -1,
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

/* ---------- 视图 ---------- */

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
  ctx.strokeStyle = 'rgba(255,255,255,.14)';
  ctx.lineWidth = 1 / S.scale;
  ctx.strokeRect(0, 0, S.w, S.h);

  S.rects.forEach((r, i) => {
    const on = i === S.sel;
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
    if (on) {
      const hs = 4.5 / S.scale;
      ctx.fillStyle = '#fff';
      for (const [hx, hy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
        ctx.fillRect(hx - hs, hy - hs, hs * 2, hs * 2);
      }
    }
  });
  ctx.restore();
}

/* ---------- 载入 ---------- */

async function loadFile(file) {
  if (!file || !/^image\//.test(file.type)) return;
  setBusy(true, '读取图片', 0);
  try {
    const bmp = await createImageBitmap(file);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(bmp, 0, 0);
    S.data = new Uint8ClampedArray(x.getImageData(0, 0, c.width, c.height).data);
    S.orig = new Uint8ClampedArray(S.data);
    S.w = c.width; S.h = c.height;
    S.name = (file.name || 'image').replace(/\.[^.]+$/, '');
    S.srcCanvas = c;
    S.origCanvas = cloneCanvas(c);
    S.rects = []; S.sel = -1;
    S.history = []; S.future = [];
    $('#empty').style.display = 'none';
    $('#info').textContent = `${S.w}×${S.h} · ${(file.size / 1048576).toFixed(1)}MB`;
    fitView(); syncUI();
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

/* ---------- 交互 ---------- */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const keys = new Set();

function hitRect(p) {
  for (let i = S.rects.length - 1; i >= 0; i--) {
    const r = S.rects[i];
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) return i;
  }
  return -1;
}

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
  const hit = hitRect(p);
  if (hit >= 0) {
    S.sel = hit;
    const r = S.rects[hit];
    S.drag = { mode: 'move', idx: hit, dx: p.x - r.x, dy: p.y - r.y };
    syncUI(); draw();
    return;
  }
  S.sel = -1;
  S.drag = { mode: 'new', x0: clamp(p.x, 0, S.w), y0: clamp(p.y, 0, S.h), x1: 0, y1: 0 };
});

view.addEventListener('pointermove', e => {
  if (!S.w) return;
  const p = toImg(e);
  if (!S.drag) {
    view.style.cursor = hitRect(p) >= 0 ? 'move' : 'crosshair';
    return;
  }
  const d = S.drag;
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
  } else if (d.mode === 'move') {
    const r = S.rects[d.idx];
    r.x = clamp(p.x - d.dx, 0, S.w - r.w);
    r.y = clamp(p.y - d.dy, 0, S.h - r.h);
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
  view.style.cursor = 'crosshair';
  if (d.mode === 'new') {
    const r = norm(d);
    if (r.w >= 4 && r.h >= 4) {
      S.rects.push({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
      S.sel = S.rects.length - 1;
    }
    syncUI(); draw();
  } else if (d.mode === 'move') {
    const r = S.rects[d.idx];
    r.x = Math.round(r.x); r.y = Math.round(r.y);
    syncUI();
  }
});

view.addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('keydown', e => {
  if (e.key === ' ' && S.w) { keys.add(' '); e.preventDefault(); }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); }
  if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel >= 0 && !S.busy) {
    e.preventDefault();
    S.rects.splice(S.sel, 1); S.sel = -1; syncUI(); draw();
  }
});
window.addEventListener('keyup', e => keys.delete(' '));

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

/* ---------- 执行 ---------- */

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
    syncUI(); draw();
  } catch (e) {
    alert('消除失败：' + (e.message || e));
    console.error(e);
    S.rects = rects; syncUI(); draw();
  } finally {
    S.busy = false;
    setBusy(false);
  }
}

/* ---------- 历史 ---------- */

function pushHistory() {
  S.history.push({ data: new Uint8ClampedArray(S.data), rects: S.rects.map(r => ({ ...r })) });
  if (S.history.length > 6) S.history.shift();
  S.future.length = 0;
  syncUI();
}
function undo() {
  if (!S.history.length || S.busy) return;
  S.future.push({ data: new Uint8ClampedArray(S.data), rects: S.rects.map(r => ({ ...r })) });
  const h = S.history.pop();
  S.data = h.data; S.rects = h.rects; S.sel = -1;
  repaint(); syncUI();
}
function redo() {
  if (!S.future.length || S.busy) return;
  S.history.push({ data: new Uint8ClampedArray(S.data), rects: S.rects.map(r => ({ ...r })) });
  const h = S.future.pop();
  S.data = h.data; S.rects = h.rects; S.sel = -1;
  repaint(); syncUI();
}

/* ---------- UI ---------- */

function syncUI() {
  const host = $('#rects');
  const empty = $('#rectEmpty');
  host.querySelectorAll('.rect-item').forEach(n => n.remove());
  if (!S.rects.length) {
    if (empty) empty.style.display = '';
  } else {
    if (empty) empty.style.display = 'none';
    S.rects.forEach((r, i) => {
      const d = document.createElement('div');
      d.className = 'rect-item' + (i === S.sel ? ' on' : '');
      d.innerHTML = `<span class="idx">${i + 1}</span><span class="sz">${r.w}×${r.h}</span><span class="x">删除</span>`;
      d.addEventListener('click', ev => {
        if (ev.target.classList.contains('x')) { S.rects.splice(i, 1); S.sel = -1; }
        else S.sel = i;
        syncUI(); draw();
      });
      host.appendChild(d);
    });
  }
  $('#undoBtn').disabled = !S.history.length;
  $('#redoBtn').disabled = !S.future.length;
  $('#run').disabled = !S.rects.length || S.busy;
  $('#saveBtn').disabled = !S.w;
  $('#compareBtn').disabled = !S.w;

  if (S.rects.length) {
    const area = S.rects.reduce((a, r) => a + r.w * r.h, 0);
    const est = S.engine === 'ai'
      ? Math.max(18, (area / 20000))
      : Math.max(0.2, area / 100000 * 1.7);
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

/* ---------- 绑定 ---------- */

$('#openBtn').addEventListener('click', () => $('#file').click());
$('#file').addEventListener('change', e => {
  if (e.target.files[0]) loadFile(e.target.files[0]);
  e.target.value = '';
});
$('#run').addEventListener('click', run);
$('#undoBtn').addEventListener('click', undo);
$('#redoBtn').addEventListener('click', redo);

$('#grow').addEventListener('input', e => {
  S.grow = +e.target.value;
  $('#growV').textContent = S.grow + 'px';
});

$$('#engine button').forEach(b => b.addEventListener('click', () => {
  $$('#engine button').forEach(x => x.classList.remove('on'));
  b.classList.add('on');
  S.engine = b.dataset.e;
  $('#engineDesc').textContent = S.engine === 'ai'
    ? 'AI：LaMa 模型，复杂纹理也能补得自然。首次需下载 198MB，之后走缓存。'
    : '快速本地：0.2–0.6 秒，纯平背景或小碎块够用，复杂纹理会有涂抹感。';
  syncUI();
}));

$('#compareBtn').addEventListener('pointerdown', e => { e.preventDefault(); S.showOrig = true; draw(); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(t =>
  $('#compareBtn').addEventListener(t, () => { S.showOrig = false; draw(); }));

$('#saveBtn').addEventListener('click', () => {
  const c = document.createElement('canvas');
  c.width = S.w; c.height = S.h;
  c.getContext('2d').putImageData(new ImageData(S.data, S.w, S.h), 0, 0);
  c.toBlob(b => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(b);
    a.download = `${S.name}-clean.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
});

window.addEventListener('resize', resize);

resize(); draw(); syncUI();
window.__eraser = { S, loadFile, run, draw, fitView };
