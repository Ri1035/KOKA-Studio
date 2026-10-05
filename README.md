# KOKA-PhotoKit

> 纯本地的图片处理工具箱：压缩、格式转换、改尺寸/DPI、GIF 压缩、裁剪、水印、滤镜、AI 抠图，全部基于 WebAssembly 在浏览器内完成，图片不上传任何服务器。

![React](https://img.shields.io/badge/-React-61dafb?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/-TypeScript-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/-Vite-646cff?logo=vite&logoColor=white)
![WebAssembly](https://img.shields.io/badge/-WebAssembly-654ff0?logo=webassembly&logoColor=white)
![Cloudflare Pages](https://img.shields.io/badge/Cloudflare%20Pages-在线体验-F38020?logo=cloudflare&logoColor=white)

## ✨ 项目简介

KOKA-PhotoKit 是一个基于 WebAssembly 的纯前端图片处理工具箱。所有编解码与推理都在浏览器本地完成，图片不经过任何服务器，无付费功能。支持导入 JPG / PNG / WebP / AVIF / GIF / BMP / HEIC（HEIC 自动转 JPEG）。

变更历史见 [CHANGELOG.md](./CHANGELOG.md)。

## 🚀 特性亮点

| 类别 | 能力 |
| --- | --- |
| 图片压缩 | 固定质量滑杆，支持 MozJPEG / OxiPNG / libwebp / AVIF 编解码器 |
| 指定大小 | 质量二分搜索 + 尺寸阶梯兜底，精确压到目标 KB/MB |
| 格式转换 | JPG / PNG / WebP / AVIF 互转，透明像素自动填白底 |
| 尺寸与 DPI | 像素/百分比缩放、锁定纵横比；DPI 纯字节补丁不重编码 |
| GIF 压缩 | gifsicle lossy 二分 + 尺寸阶梯，支持指定目标大小 |
| 裁剪 / 水印 / 滤镜 | 预设比例裁剪；文字水印可调字号、透明度、位置、颜色；亮度/对比度/饱和度/模糊调节 |
| AI 抠图 | 自动抠图与背景替换（纯色/渐变），本地 ONNX 推理 |
| 批量处理 | Base64 互转；最多 100 张批量处理（Web Worker 池），单张下载或 ZIP 打包 |

## 📖 快速开始

```bash
npm install
npm run dev      # 开发服务器
npm run test     # 单元测试（Vitest）
npm run build    # 生产构建 -> dist/
```

适合不想把图片传到第三方平台、又需要批量压缩 / 转换 / 抠图的场景：全部在浏览器本地完成，隐私友好。

## 🌐 在线体验

| 入口 | 地址 |
| --- | --- |
| 在线体验 | https://photo-toolkit.pages.dev |
| 源码仓库 | https://github.com/Ri1035/photo-toolkit |

## 🧰 技术栈

- Vite + React 19 + TypeScript + Zustand + Web Workers
- 编解码：[@jsquash/*](https://github.com/GoogleChromeLabs/squoosh/tree/dev/codecs)（Apache-2.0）
- GIF：gifsicle-wasm-browser（MIT）；HEIC：heic-to（LGPL-3.0）
- AI 抠图：[@imgly/background-removal](https://github.com/imgly/background-removal-js)（AGPL-3.0）
- ZIP：JSZip（MIT）

## 📦 部署

静态站点，`npm run build` 产物在 `dist/`，可托管到 Cloudflare Pages 等任意静态服务器。

## 🙏 参考与致谢

- [GoogleChromeLabs/squoosh 的 codecs](https://github.com/GoogleChromeLabs/squoosh/tree/dev/codecs)（@jsquash/*，Apache-2.0）→ 图片编解码
- gifsicle-wasm-browser（MIT）→ GIF 压缩
- heic-to（LGPL-3.0）→ HEIC 解码
- [imgly/background-removal-js](https://github.com/imgly/background-removal-js)（AGPL-3.0）→ AI 抠图
- JSZip（MIT）→ 批量打包下载

> 各编解码与本地推理的具体实现见源码（`src/`），详细实现不做展开。

## 修改记录

> 说明：修改记录仅记录文档维护变更，不计入版本更新。

| 日期 | 修改内容 |
| --- | --- |
| 2026-10-05 | README 精简为项目介绍，补充 topics 标签 |
| 2026-10-05 | README 美化丰富：补充在线体验与参考来源，完善使用说明 |