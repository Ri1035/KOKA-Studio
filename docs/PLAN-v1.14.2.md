# 开发计划 · v1.14.2（透明 PNG 黑底修复）

> 本文档是本版本的任务账本：会话上下文丢失时，按此文档恢复进度。
> 状态标记：[ ] 未开始 / [x] 已完成 / [~] 进行中
> 项目根：`/workspace/pingtu` ｜ 仓库：Ri1035/pingtu ｜ 线上：https://pingtu-ch8.pages.dev

## 需求（用户原话归纳）

1. **token 轮换**：GitHub / Cloudflare 新 token 已写入 `/workspace/.secrets/pingtu.env`（仓库外，勿提交）。✅ 已验证有效
   - 注意：Cloudflare 新 token 为 `cfat_` 前缀的**账户级 token**，`/user/tokens/verify` 端点不适用（会误报 Invalid API Token），应改用 `/accounts` 或 Pages 项目端点验证。
   - GitHub API 在共享出口 IP 上偶发 60/h 限流（`x-ratelimit-limit: 60`），不代表 token 失效；以 `git push --dry-run` 鉴权结果为准。
2. **透明 PNG 黑底修复**：上传的透明底 PNG「添加为浮层」后不是透明底，出现黑底，无法纯透明底浮在图片上方，需优化。
3. **版本管理与日志**：版本号、CHANGELOG、HANDOVER、tag 照常；本计划文档防上下文淹没。

## 根因分析（已定位）

| # | 位置 | 问题 | 影响 |
| --- | --- | --- | --- |
| 1 | `App.tsx` `handleAddAssetAsOverlay` | 浮层的绘制源 `source` 用的是 **JPEG 压缩缩略图**（`img.src = thumb`）——JPEG 无 alpha 通道，透明区直接变黑；且缩略图上限 400px，清晰度也差 | **核心 bug**：浮层黑底 |
| 2 | `useAssets.ts` `makeThumbnail` | 素材库缩略图一律 `toDataURL('image/jpeg', 0.82)`，PNG/GIF/WebP 的透明区变黑 | 素材网格缩略图黑底 |
| 3 | `image.ts` `makeThumbnail` | 图片托盘缩略图一律 `toDataURL('image/jpeg', 0.72)`，同上 | 托盘缩略图黑底 |

不受影响的路径（已核查，无需改动）：
- 长图渲染/导出 `longCollage.ts`：透明背景逻辑正确，JPEG 导出前强制铺底色；
- 水印图上传 `WatermarkPanel.tsx`：FileReader 读原始字节，PNG alpha 保留；
- 素材编辑器 `AssetEditor.tsx`：产物 `toBlob('image/png')`；
- 浮层绘制 `render.drawAssetOverlay`：`ctx.drawImage(source)` 本身保留 alpha——问题只在 source 的来源。

## 修复方案

### A. 浮层改用原始 blob 解码（核心）
- `App.tsx` `handleAddAssetAsOverlay` 改为 async：`URL.createObjectURL(file)` → `Image` → `await onload` → 再 `addOverlay`（同时消除「图未加载完首帧不显示」的时序问题）；`onerror` 时释放 URL。
- `AssetPanel` 传入的 `file` 已是素材原始 blob（`new File([asset.blob], …)`），无需改动。

### B. 缩略图按来源选择编码器（保留 alpha）
- 规则：来源为 png / gif / webp / avif / svg（或 type 未知）→ 缩略图编码用 `image/png`；jpeg/bmp 等不透明来源仍用 jpeg（体积小）。
- `useAssets.ts`：`analyzeImage(blob)` 把 `blob.type` 传入 `makeThumbnail`。
- `image.ts`：`loadImageFiles` 把 `file.type` 传入 `makeThumbnail`。
- 浮层仍以原始 blob 为绘制源，缩略图仅用于素材网格/托盘展示。

## 文件改动清单

| 文件 | 改动 | 状态 |
| --- | --- | --- |
| `src/App.tsx` | `handleAddAssetAsOverlay` 改用原始文件解码（async + onload） | [x] |
| `src/hooks/useAssets.ts` | `makeThumbnail` 按来源 MIME 选择 png/jpeg 编码 | [x] |
| `src/lib/image.ts` | 同上（图片托盘缩略图） | [x] |
| `src/i18n.ts` | 版本号 v1.14.2 | [x] |
| `package.json` | 1.14.2 | [x] |
| `CHANGELOG.md` | 1.14.2 条目 | [x] |
| `HANDOVER.md` | 当前版本 + 版本表 | [x] |

## 验证清单

- [x] `npm run typecheck`（tsc --noEmit）通过
- [x] `npm run build` 通过（gzip ≈ 100 KB）
- [x] 浏览器实测（Playwright，7 项断言全部通过，脚本 `/workspace/shots/test_v1142.py`）：
  - 用 PIL 生成 800×800 透明底红圆 PNG 作为测试素材
  - 上传照片 + 透明 PNG 素材 → 素材网格缩略图 `src` 以 `data:image/png` 开头（alpha 保留）
  - 「添加为浮层」→ 读画布像素：圆心为红色 `(230,30,30)`、浮层透明角与底下照片完全一致（`[247,248,249]` vs `[247,248,249]`）
  - 图片托盘缩略图同样 `data:image/png` 开头
  - 导出 PNG 2048×836（此时两图并排自动比例），浮层透明区显示照片非黑底
- [x] 截图留档 `/workspace/shots/overlay-transparent-v1142.png`（素材缩略图透明棋盘格正常、画布圆外无黑方块）
- 实测备注：预览 `.stage-inner canvas` 是舞台面（letterbox 容器），宽高比 ≠ 设计比例；导出画布才是设计比例。导出按钮在「样式」tab 内（v1.6.1 合并），无独立「导出」tab。

## 发布步骤

- [x] commit（fix）→ push → tag `v1.14.2` → push tag
- [x] `npm run build` 后 `wrangler pages deploy dist --project-name pingtu`（若自动构建失败按 HANDOVER §7 手动补发）
- [x] 线上验证 bundle hash 与本地一致、版本号 v1.14.2
- [x] HANDOVER 登记发布 commit（docs commit → push）
- 发布 commit：代码 `4baaec8` ｜ 线上 bundle `assets/index-BdB85eQR.js`（含 v1.14.2）
