<div align="center">

<img src="public/logo.svg" width="84" height="84" alt="KOKA Studio Logo" />

# KOKA Studio

**简洁苹果浅色风格的纯本地多媒体与开发者工作台**

**当前版本 `v1.9`** · **纯浏览器离线运算 · MIT License**

[在线工作台](https://photo-toolkit.pages.dev) · [更新日志](CHANGELOG.md) · [问题反馈](https://github.com/Ri1035/photo-toolkit/issues)

</div>

---

> [!IMPORTANT]
> **零上传 · 隐私优先**：所有图片编解码、DPI 无损改写、AI 抠图与框选消除、拼图合成、音视频处理以及开发编码转换均基于浏览器本地 `WebAssembly` / `WebCodecs` / `Web Worker` / `IndexedDB` 完成，任何文件都不会离开你的设备。

## 五大集成工作台

| 路由 | 工作台 | 核心能力 | 本地运算内核 |
| --- | --- | --- | --- |
| `/` · `/photo` | **图片工坊** | 桌面级三栏一屏工作台（画布实时预览、可拖拽对比滑杆、全页拖放与 `Ctrl+V` 粘贴、拖图自动处理）；支持 **修改尺寸**（默认按像素 800×800 / 1440×1440 + 锁定纵横比）、修改 DPI（多段元数据无损写入）、画布裁剪、网格切图、压缩 / 指定大小、格式转换、Base64、SVGO、GIF 压缩、实时水印滤镜、智能抠图 | `@jsquash/*`、零 WASM DPI 补丁、`gifsicle`、`heic-to`、`@imgly/background-removal`、`svgo` |
| `/eraser` | **框选消除** | 矩形框选消除艺术字/杂物/水印、**框外像素逐字节无损导出 PNG**、浮动贴纸叠加、全页防卡拖放与右侧吸底行动栏、本地 LaMa AI 模型缓存管理 | 多尺度 PatchMatch + 隔离 Worker 单线程 `onnxruntime-web`（LaMa ONNX） |
| `/collage` | **拼图工坊** | 1~16 张图片网格拼图（207 套布局 + 原图比例拼图）、无缝拼接、长拼图交叉渐变与切片、吸底常驻一键导出、自由文字与水印模板、本地素材库 | Canvas 2D 高清渲染 + 统一 `IndexedDB` 共享素材库 |
| `/video` | **音视频工坊** | 左侧 52 项工具秒搜/收藏导航 + 右侧统一处理台：格式互转、裁剪拼接、无损流拷贝、音频提取、配乐调色、加减水印、视频转 GIF 与多帧抽取，支持处理中途取消 | `@ffmpeg/ffmpeg` 多线程内核 + 浏览器原生 `WebCodecs` |
| `/tools` | **开发工具** | 左侧 20 款工具秒搜导航 + 右侧全高双栏工作台：JSON、进制/Base64/MD5/SHA、URL/JWT/UUID、Crontab、HTML 沙盒、代码转图片、时间戳/GeoHash、配色/取色、二维码/条形码、Markdown/Mermaid/LaTeX | `shiki/core`、`mermaid`、`katex`、`qrcode`、`jsbarcode`、`cron-parser` |

## 跨模块无缝协作

处理结果无需「先下载到本地再重新上传」，五大工坊之间通过内存流转总线与共享 `IndexedDB` 自动衔接：

```mermaid
flowchart LR
  P["图片工坊\nDPI · 裁剪 · 抠图 · 切图 · SVG"]
  E["框选消除\nPatchMatch · LaMa · 贴纸"]
  C["拼图工坊\n207 套网格 · 长拼图 · 水印"]
  V["音视频工坊\n52 项剪辑转码 · 抽帧 · 转 GIF"]
  DB[("统一 IndexedDB\n共享透明贴纸与素材库")]

  P -- "成品 / 切片一键直发" --> E
  P -- "成品 / 切片批量直发" --> C
  E -- "消除后画面一键发拼图" --> C
  V -- "GIF / 视频抽帧直发" --> P
  V -- "GIF / 视频抽帧直发" --> E
  V -- "抽帧批量直发" --> C
  E <--> DB
  C <--> DB
```

## 工程与性能设计

- **独立 Worker 隔离推理**：`框选消除` 使用独立的模块 Worker 并在 `/ort/` 载入单线程版 `onnxruntime-web` WASM，彻底避免与首页「智能抠图」（`@imgly/background-removal`）争抢线程或全局状态；`LaMa 198 MB` 模型支持自建 R2 / HF 镜像多源断点续传与 CacheStorage 持久化。
- **按需拆分与快路径**：
  - 独立「修改 DPI」直走原生二进制零重编码路径，同步改写 PNG（`pHYs / eXIf / XMP`）与 JPEG（`JFIF / EXIF / APP13 / XMP`）全量分辨率块，既无损又免加载编解码器；
  - 视频 `ffmpeg`、图片 Wasm 编解码器、20 款开发工具以及 `shiki/core` 精选 20 种代码语言包均严格按操作或路由动态懒加载；
  - 图片批量队列按执行槽位延迟读取内存并串行控制抠图推理，防止多图并发内存峰值与 ObjectURL 泄漏。
- **跨源隔离头兼容**：`Vite` 与生产站点统一配置 `Cross-Origin-Opener-Policy: same-origin` 与 `Cross-Origin-Embedder-Policy: credentialless`，兼顾多线程 `ffmpeg.wasm` (`SharedArrayBuffer`) 与跨域 AI 模型权重加载。

## 本地开发与校验

```bash
# 安装依赖
npm install

# 启动本地开发服务器（含 COOP / COEP 隔离头）
npm run dev

# 运行 Vitest 单元测试
npm test

# 运行 Oxlint 静态检查
npm run lint

# TypeScript 类型检查并构建生产包至 dist/
npm run build

# 本地预览生产构建
npm run preview
```

<details>
<summary>核心技术栈速览</summary>

- **前端底座**：React 19 · TypeScript · React Router 7 · Vite 8 · Tailwind CSS v4 · Zustand 5
- **媒体与图像**：`@jsquash/*` (`jpeg` / `png` / `webp` / `avif` / `oxipng` / `resize`) · `gifsicle-wasm-browser` · `heic-to` · `@imgly/background-removal` · `onnxruntime-web` · `@ffmpeg/ffmpeg` · `mediabunny` · `svgo`
- **开发者与图表**：`shiki/core` (`@shikijs/engine-javascript`) · `mermaid` · `katex` · `react-markdown` · `remark-gfm` · `qrcode` · `jsbarcode` · `html-to-image` · `cron-parser` · `cronstrue`
- **质量保障**：Vitest · Oxlint · Wrangler

</details>

## 仓库分支说明

本项目将原五个独立工具仓库整合为统一主干，并在同一仓库保留完整历史的只读归档旁支（互不干扰且不触发冗余部署）：

| 分支 | 说明 | 部署状态 |
| --- | --- | --- |
| `main` | **KOKA Studio** 主分支（五合一统一工作台） | 当前启用，部署至生产站点 |
| `legacy/photo-toolkit` | 原「泡泡图片工坊」独立仓库完整历史归档 | 仅归档，不启用 / 不部署 |
| `legacy/pingtu` | 原「拼图工坊」独立仓库完整历史归档 | 仅归档，不启用 / 不部署 |
| `legacy/videokit-clone` | 原「音视频工坊」独立仓库完整历史归档 | 仅归档，不启用 / 不部署 |
| `legacy/toolbox` | 原「TOOLBOX 开发者工具」独立仓库完整历史归档 | 仅归档，不启用 / 不部署 |
| `legacy/koka-eraser` | 原「KOKA-Eraser 框选消除」独立仓库完整历史归档 | 仅归档，不启用 / 不部署 |

---

<div align="center">

基于 MIT 协议开源 · © 2026 [KOKA](https://github.com/Ri1035) · [查看更新日志](CHANGELOG.md)

</div>
