# KOKA-PhotoKit

> 纯本地的图片处理工具箱：压缩、格式转换、改尺寸/DPI、GIF 压缩、裁剪、水印、滤镜、AI 抠图，全部基于 WebAssembly 在浏览器内完成，图片不上传任何服务器。

## 项目简介

KOKA-PhotoKit 是一个基于 WebAssembly 的纯前端图片处理工具箱。所有编解码与推理都在浏览器本地完成，图片不经过任何服务器，无付费功能。支持导入 JPG / PNG / WebP / AVIF / GIF / BMP / HEIC（HEIC 自动转 JPEG）。

变更历史见 [CHANGELOG.md](./CHANGELOG.md)

## 主要功能

- 图片压缩：固定质量滑杆，支持 MozJPEG / OxiPNG / libwebp / AVIF 编解码器
- 指定大小：质量二分搜索 + 尺寸阶梯兜底，精确压到目标 KB/MB
- 格式转换：JPG / PNG / WebP / AVIF 互转，透明像素自动填白底
- 修改尺寸与 DPI：像素/百分比缩放、锁定纵横比；DPI 纯字节补丁不重编码
- GIF 压缩：gifsicle lossy 二分 + 尺寸阶梯，支持指定目标大小
- 裁剪 / 水印 / 滤镜：预设比例裁剪；文字水印可调字号、透明度、位置、颜色；亮度/对比度/饱和度/模糊调节
- AI 抠图：自动抠图与背景替换（纯色/渐变），本地 ONNX 推理
- Base64 互转；最多 100 张批量处理（Web Worker 池），单张下载或 ZIP 打包

## 本地开发

```bash
npm install
npm run dev      # 开发服务器
npm run test     # 单元测试（Vitest）
npm run build    # 生产构建 -> dist/
```

## 技术栈

- Vite + React 19 + TypeScript + Zustand + Web Workers
- 编解码：[@jsquash/*](https://github.com/GoogleChromeLabs/squoosh/tree/dev/codecs)（Apache-2.0）
- GIF：gifsicle-wasm-browser（MIT）；HEIC：heic-to（LGPL-3.0）
- AI 抠图：[@imgly/background-removal](https://github.com/imgly/background-removal-js)（AGPL-3.0）
- ZIP：JSZip（MIT）

## 部署

静态站点，`npm run build` 产物在 `dist/`，可托管到 Cloudflare Pages 等任意静态服务器。

## 修改记录

> 说明：修改记录仅记录文档维护变更，不计入版本更新。

| 日期 | 修改内容 |
| --- | --- |
| 2026-10-05 | README 精简为项目介绍，补充 topics 标签 |
