# 更新日志

## [0.3] - 2026-10-26

### ★ 模型改为显式下载 + 自建 R2 源 + 浮动素材贴纸 + 图标对齐

来自用户 5 条需求，逐条落地。

#### ① 模型可直接下载，不必先放图片
顶栏新增「AI 模型」按钮，弹层内可：
- **存入浏览器缓存**（推理直接用）
- **下载到磁盘**（自己留存 / 迁移 / 离线部署）
- **从本地文件导入**（用别的工具下载后手动载入）

#### ② 模型下载老是失败 → 自建 R2 为主源
- 新建 R2 桶 `koka-eraser`，上传 `lama_fp32.onnx`（198.4MB），开启 `r2.dev` 公共访问
- 配 CORS（`Access-Control-Allow-Origin: *`，暴露 `Content-Range`）
- 源顺序：**自建 R2 → hf-mirror → HuggingFace**，逐个回退
- **断点续传**：中途断了用 `Range` 从已收字节继续，最多重试 3 次
- 每个源单独显示状态与失败原因，不再静默

实测：R2 返回 `206` + `Content-Range: bytes 0-1023/208044816`，
浏览器流式下载 6 秒收 1.7MB、55 次进度事件 → 链路可用。

#### ③ 浮动图片素材（贴纸）
- **只读本地**：`showDirectoryPicker()` 选文件夹（不支持则退 `webkitdirectory`），也可多选文件
- **透明 PNG 优先**，其他图片同样可用；缩略图库 + 单击添加
- **自由变换**：拖拽移动、角点等比缩放、顶部手柄旋转（Shift 吸附 15°）、`[` `]` 调层级、`Delete` 删除
- **独立图层**：消除只作用于底图，**贴纸不会被一起糊掉**，导出时按 z 合成
- **刷新即恢复**：素材 Blob 存 IndexedDB，底图与贴纸布局也存 IndexedDB → 刷新后自动还原
  （实测：刷新后底图 1400×1000、素材 1 个、贴纸 1 层全部回来）

#### ④ 网站图标与 KOKA-VectorKit 一致
从 vectorkit `public/` 复制 favicon.svg / favicon.ico / apple-touch-icon.png /
icon-light-{32,64,192,512} / icon-dark-{32,192}，并补齐 `theme-color`（#EFEAF8 / #171327）
与 `mask-icon`，与 vectorkit 完全同源。

#### ⑤ 版本管理 / 日志 / 计划文档
- 版本推进 **v0.2 → v0.3**
- 新增 `docs/PLAN.md`（跨会话接续入口：需求拆解、设计、约束、任务清单）
- 本 CHANGELOG 条目

### 工程说明
- 模型分发抽成 `model.js`（源列表 / 续传 / 缓存 / 另存 / 导入），`lama.js` 只负责推理
- 持久化抽成 `store.js`（IndexedDB：`assets` + `kv`）
- 贴纸图层模型：底图 RGB A 与贴纸列表完全解耦，导出时才合成

## [0.2] - 2026-10-26

### 顶栏新增「位图转矢量」回跳入口 → KOKA-VectorKit

与 vectorkit 顶栏的「框选消除」互为双向入口，两站可互相直达。
用 `<a>` 语义（新窗口打开），样式与本站按钮同族但更克制（次要操作）。

## [0.1] - 2026-10-26

首个可用版本。

### 功能
- 框选消除：多矩形框选、拖动移动、逐项删除、撤销/重做、缩放平移
- 双引擎：**AI 精细**（LaMa / ONNX Runtime WASM）与**快速本地**（多尺度 PatchMatch）
- 无损导出 PNG；框外像素逐字节保持不变

### 关键实测（决定了技术路线）
| 方案 | 框内 PSNR | 单次耗时 | 结论 |
| --- | --- | --- | --- |
| Criminisi 样例填充（纯 JS） | 23.1 dB | 43 s | 太慢且糊，弃用 |
| 多尺度 PatchMatch + 加权平均 | 21.2 dB | 0.5 s | 纹理被平均成平板灰，弃用 |
| 多尺度 PatchMatch + 胜者通吃 | 24.5 dB | 0.4 s | 有拼贴块，保留为「快速本地」 |
| **LaMa + 智能字迹 mask** | 32.1 dB | 19 s | mask 易过覆盖，残影 |
| **LaMa + 矩形 mask** | **46.9 / 44.6 / 42.6 dB** | 20–28 s | **采用，视觉自然** |

- 三个用例：草地缓坡 64px 艺术字 / 跨道路硬边 40px / 岩石纹理 26px，
  真值为"未加字的原图"，逐像素比对
- 框外无损：1,382,575 像素零差异

### 踩坑记录
- **LaMa 不能走 WebGPU**：FFC 的广播加法在 WebGPU 上报 `Can't perform binary op on the given tensors`，
  或输出整片泛白；必须 WASM
- **PatchMatch 的"加权平均投票"会把高频纹理平均成平板灰**，这是 v0.1 开发中最主要的返工点
- **智能字迹 mask 灵敏度 >1 会过覆盖**（几乎涂满整框），反而使 LaMa 产生残影；
  实测 sens=1 才贴合笔画，但召回不足 → 最终默认走矩形 mask
- ONNX Runtime 需要同时分发 `ort-wasm-simd-threaded.mjs` 与 `.wasm`，只给 wasm 会报
  "Failed to fetch dynamically imported module"
- 模型输出量纲不统一（0–1 或 0–255），需运行时自适应
