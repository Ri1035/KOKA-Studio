/* 构建：复制源文件到 dist/，注入版本号，并带上 ONNX Runtime 的 wasm */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

const FILES = ['index.html', 'app.js', 'inpaint.js', 'lama.js', 'model.js', 'store.js', 'README.md'];
let total = 0;
for (const f of FILES) {
  const src = path.join(root, f);
  if (!fs.existsSync(src)) continue;
  let txt = fs.readFileSync(src, 'utf8').replace(/\{\{VERSION\}\}/g, 'v' + pkg.version);
  fs.writeFileSync(path.join(dist, f), txt);
  total += Buffer.byteLength(txt);
  console.log(`  ${f.padEnd(14)} ${(Buffer.byteLength(txt) / 1024).toFixed(1)} KB`);
}

/* 静态资源（图标等）：整目录复制 */
{
  const pub = path.join(root, 'public');
  if (fs.existsSync(pub)) {
    const dst = path.join(dist, 'public');
    fs.cpSync(pub, dst, { recursive: true });
    const n = fs.readdirSync(dst).length;
    for (const f of fs.readdirSync(dst)) total += fs.statSync(path.join(dst, f)).size;
    console.log(`  public/        ${n} 个文件`);
  }
}

/* ONNX Runtime：只带单线程 wasm（11MB，Pages 单文件上限 25MiB 以内） */
const ortDir = path.join(root, 'node_modules/onnxruntime-web/dist');
const vendor = path.join(dist, 'vendor');
fs.mkdirSync(vendor, { recursive: true });
for (const f of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  const src = path.join(ortDir, f);
  if (!fs.existsSync(src)) { console.warn('  缺少 ' + f); continue; }
  fs.copyFileSync(src, path.join(vendor, f));
  const sz = fs.statSync(src).size;
  total += sz;
  console.log(`  vendor/${f.padEnd(28)} ${(sz / 1048576).toFixed(1)} MB`);
}
console.log(`  产物总量        ${(total / 1048576).toFixed(1)} MB  (v${pkg.version})`);
