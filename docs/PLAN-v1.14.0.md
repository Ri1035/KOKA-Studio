# 开发计划 · v1.14.0（原图比例拼图 + 尺寸联动优化）

> 本文档是本版本的任务账本：会话上下文丢失时，按此文档恢复进度。
> 状态标记：[ ] 未开始 / [x] 已完成 / [~] 进行中
> 项目根：`/workspace/pingtu` ｜ 仓库：Ri1035/pingtu ｜ 线上：https://pingtu-ch8.pages.dev

## 需求（用户原话归纳）

1. **token 轮换**：GitHub / Cloudflare token 已更新到 `/workspace/.secrets/pingtu.env`（仓库外，勿提交）。✅ 已完成
2. **新增「原图比例拼图」**，入口放在布局面板：
   - 根据导入图片数量选择 行 × 列 拼图；
   - 图片保持**原图比例**、大小不受格子（画框）约束、不裁切；
   - 用户可自行调整行数和列数（例：5 张 → 1 列 5 行；6 张 → 2 列 3 行 或 3 列 2 行）；
   - 画布形状由图片原图比例 + 行列排布**自动决定**。
3. **尺寸联动优化**：「导出宽度 / 输出尺寸 / 画布比例 / 画布尺寸」应联动，实际却出现数值完全隔开。
4. **版本管理与日志**：版本号、CHANGELOG、HANDOVER、tag 照常；另外要求**计划文档**避免上下文淹没（即本文件）。

## 关键设计决策（已定，勿反复）

### A. 原图比例拼图的几何模型（justified 行模型）
- 网格 rows × cols，图片按顺序行优先填入；`rows*cols < count` 时多余图片进「未使用」。
- **每一行按内容宽度铺满**：行内各图按原图比例缩放到同一行高，行高 = (内容宽 − (k−1)×gap) / Σ(行内图片宽高比)。
- 空行自动塌缩；最后一行不满时同样铺满（每行都满宽，无留白）。
- 画布设计宽固定 BASE_WIDTH=1600，画布设计高 = Σ行高 + (行数−1)×gap + 2×margin → 画布比例自动导出。
- 1 列 N 行 ≙ 现有长拼图的堆叠观感；预览与导出共用同一份解算结果。
- 实现位置：`geometry.solveOriginalGrid(ratios, rows, cols, contentWidth, gap)`（纯函数，设计像素、内容区相对坐标）。
- 场景挂载：`CollageScene.originalGrid?: { cells, names, contentHeight } | null`；`computeRatio` / `drawCollage` / `CollageStage.solved` 三处按此分支（模板布局路径完全不受影响）。
- 格子命名 `g1..gN` 与 photos 一一对应；单格边框/图片变换(旋转/镜像/缩放/平移)继续可用。
- **不适用**并需在原图模式下隐藏的工具条按钮：放大/缩小格子、单框调整（cellTrack 烘焙的是模板轨道，原图模型无轨道）。

### B. 尺寸联动（四值一个闭环）
- 新增 `render.computeExportSize(scene, options)`：
  - `ratio === 'custom'` → 输出 = 画布尺寸**精确值**（customWidth × customHeight）；
  - 其它 → 输出 = 导出宽度 × (导出宽度 ÷ 画布比例)（现状不变）。
- `export.renderToBlob` 改用 `computeExportSize`；预览 `drawCollage` 仍用 `computeCanvasSize`（宽度驱动，不受影响）。
- 导出面板在 custom 模式下：点导出宽度档位 / 改导出宽度数字 → **等比缩放画布尺寸**（customWidth/Height 同步改写），保证导出宽度永不失效；
  输出尺寸显示 = 画布尺寸精确值。非 custom 模式行为不变。
- 原图比例拼图模式下：画布比例由模式自动决定，样式面板的比例按钮禁用 + 提示。
- 单一事实源：输出尺寸永远由 `computeExportSize` 推导显示，四个数值不再各说各话。

## 文件改动清单

| 文件 | 改动 | 状态 |
| --- | --- | --- |
| `src/types.ts` | 新增 `OriginalGridConfig` | [x] |
| `src/lib/geometry.ts` | 新增 `solveOriginalGrid` | [x] |
| `src/lib/render.ts` | `CollageScene.originalGrid`；`computeRatio` 分支；`drawCollage` 分支；`computeExportSize` | [x] |
| `src/lib/export.ts` | `renderToBlob` 用 `computeExportSize` | [x] |
| `src/hooks/useCollage.ts` | `origGrid` 状态（持久化 + URL `og/orr/orc`）、`origSolution` memo、slots 分支、scene 挂载、模式切换复位 cellTrack、容量自动补行（以 photos.length 为准） | [x] |
| `src/components/LayoutPanel.tsx` | 布局方式 segmented（模板 / 原图比例拼图）+ 行列步进器 + 迷你行列预览；原图模式隐藏「图片数量」选择器、容量不足提示 | [x] |
| `src/components/StylePanel.tsx` | 原图模式下比例按钮禁用 + 提示 | [x] |
| `src/components/ExportPanel.tsx` | `computeExportSize`；custom 模式导出宽度 ↔ 画布尺寸双向同步 | [x] |
| `src/components/CollageStage.tsx` | `solved` 分支支持原图模式；原图模式隐藏轨道类按钮 | [x] |
| `src/i18n.ts` | 新文案（中英）+ 版本号 v1.14.0 | [x] |
| `src/index.css` | `.orig-grid-thumb` / `.orig-stepper` / `.orig-grid-row` 小样式 | [x] |
| `package.json` | 1.14.0 | [x] |
| `CHANGELOG.md` | 1.14.0 条目 | [x] |
| `HANDOVER.md` | 版本行 / 功能条目 / 版本表 | [x] |

## 实测中的补充修复

- **原图模式口径统一**：画布解算用「全部导入图片」，但容量补足/迷你预览原来用「图片数量」选择器 count（默认 2），5 张图导入后预览只显示 2 格、扩容不触发。已统一以 `photos.length` 为准（`setOrigGrid` 补足 + 自动扩容 effect + 迷你预览），「图片数量」选择器在原图模式下隐藏（它是模板槽位概念）。
- **容量不足提示**：行 × 列 < 导入图片数时，布局面板给出「还有 N 张未入画布，请增大行数或列数」提示（`origGridOverflow`，中英）。
- `export.ts` 调用 `computeExportSize` 传参修正（`{ width }` 对象而非数字）。

## 验证清单

- [x] `npm run typecheck`（tsc --noEmit）通过
- [x] `npm run build` 通过（gzip ≈ 99.42 KB）
- [x] `npm run check:layouts` 通过（207 套布局不受影响）
- [x] 浏览器实测（Playwright，18 项断言全部通过，脚本 `/workspace/shots/test_v1140.py`）：
  - 上传 5 张不同比例样张 → 原图模式默认 2 列 3 行（容量 ≥5）→ 1 列 5 行 → 画布竖长条（155×678），各图高度随原图比例变化，无裁切、无变形
  - 追加第 6 张 → 容量自动扩展（6×1）→ 2 列 3 行（点列+1 行自动补足）→ 预览填充 6 格
  - URL 参数 `og=1&orr=5&orc=1` 正确写入
  - 切回模板布局 → 样式面板比例按钮恢复可用
  - custom 画布 1600×800 → 点导出宽度 2048 档 → 画布尺寸联动为 2048×1024，输出尺寸显示 2048×1024（精确值）
  - 切 1:1 比例 → 输出尺寸 = 2048×2048（导出宽度 × 比例）
  - 实际下载 PNG 验证像素 = 2048×2048 ✓
  - 截图：`/workspace/shots/orig-5-1col5row.png`、`/workspace/shots/orig-6-2col3row.png`

## 发布步骤

- [x] commit（feat）→ push → tag `v1.14.0` → push tag
- [x] `npm run build` 后 `wrangler pages deploy dist --project-name pingtu`
- [x] 线上验证版本号 v1.14.0（bundle `assets/index-eBez--Q6.js` 含 2 处 v1.14.0）
- [x] HANDOVER 登记发布 commit（docs commit → push）
- 发布 commit：代码 `575fee6` ｜ 文档 `（本提交）`
