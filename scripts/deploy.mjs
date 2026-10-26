/* 部署到 Cloudflare Pages（项目名 koka-eraser）
 * ⚠️ 必须用本脚本，不要手敲项目名 —— 曾因误传 project-name 覆盖掉别的站点 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROJECT = 'koka-eraser';

console.log(`\n> 部署到 Cloudflare Pages（项目 ${PROJECT}）`);
const r = spawnSync('npx', ['wrangler', 'pages', 'deploy', 'dist',
  '--project-name=' + PROJECT, '--branch=main', '--commit-dirty=true'], {
  cwd: root, stdio: 'inherit', shell: true,
});
process.exit(r.status ?? 1);
