/* 本地静态服务（开发/测量用） */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.argv[2] || 5300);

/* vendor/ 不入库（由 build 从 node_modules 复制）。本地直接跑 serve 时若缺失则自动补一份 */
{
  const v = path.join(root, 'vendor');
  const srcDir = path.join(root, 'node_modules/onnxruntime-web/dist');
  const need = ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm'];
  if (!need.every(f => fs.existsSync(path.join(v, f))) && fs.existsSync(srcDir)) {
    fs.mkdirSync(v, { recursive: true });
    for (const f of need) {
      const s = path.join(srcDir, f);
      if (fs.existsSync(s)) fs.copyFileSync(s, path.join(v, f));
    }
    console.log('[serve] 已自动补齐 vendor/');
  }
}
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.md': 'text/markdown; charset=utf-8',
  '.wasm': 'application/wasm', '.ico': 'image/x-icon',
};

http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  const file = path.join(root, p);
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('404'); return;
  }
  const ext = path.extname(file).toLowerCase();
  // 开发时也注入版本号，避免看到 {{VERSION}}
  let body = null;
  if (ext === '.html') {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    body = fs.readFileSync(file, 'utf8').replace(/\{\{VERSION\}\}/g, 'v' + pkg.version);
  }
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  if (body !== null) res.end(body);
  else fs.createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log('serving http://127.0.0.1:' + port));
