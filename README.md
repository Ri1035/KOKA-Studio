# KOKA Studio

> 纯前端本地多媒体工作台：集图片批处理、在线拼图与长图制作、音视频转换剪辑于一体，所有运算在浏览器内本地完成，文件绝不上传。

## 主要功能

- **图片工坊**：固定质量压缩、指定大小（KB/MB）压缩、JPG/PNG/WebP/AVIF 互转、像素/百分比尺寸调整、无损 DPI 修改、GIF 动图压缩、裁剪、文字水印、滤镜、Base64 互转、本地智能抠图与背景替换（WebAssembly + Web Worker 并行，支持批量 ZIP 打包）。
- **拼图工坊**：1~16 张图片网格拼图（207 套预设布局 + 原图比例拼图）、无缝拼接、自由文字图层与系统字体探测、水印模板、IndexedDB 本地素材库与素材二次编辑、长拼图交叉渐变与切片导出。
- **音视频工坊**：基于 `ffmpeg.wasm` 多线程内核与浏览器原生 WebCodecs，提供 52 项本地音视频格式转换、压缩、裁剪、拼接、去/加水印、调色、字幕与音频提取工具。

## 本地开发

```bash
npm install
npm run dev      # 启动开发服务器
npm run test     # 运行单元测试
npm run lint     # 代码静态检查
npm run build    # 构建生产包 -> dist/
npm run preview  # 本地预览（含 COOP/COEP 隔离头）
```

## 在线地址

- https://photo-toolkit.pages.dev

## 仓库分支说明

| 分支 | 说明 | 部署状态 |
| --- | --- | --- |
| `main` | KOKA Studio 主分支（整合图片、拼图与音视频工坊） | 当前启用，部署至生产站点 |
| `legacy/photo-toolkit` | 原「泡泡图片工坊」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
| `legacy/pingtu` | 原「拼图工坊」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
| `legacy/videokit-clone` | 原「音视频工坊」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
