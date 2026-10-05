# VideoKit · 在线视频工具箱

> 纯前端在线视频处理工具集：基于 WebCodecs + ffmpeg.wasm，53 个工具在浏览器本地完成，文件不上传服务器，免费无水印。

## 项目简介

复刻自 [videokit.cc](https://www.videokit.cc/) 的在线视频工具箱，A 类功能（53 个工具）已全部实现。所有视频/音频处理均在浏览器本地完成，无需上传服务器；支持浅色/深色主题与中英双语界面，常用工具可一键收藏，适配桌面与移动端。

变更记录见 [CHANGELOG.md](./CHANGELOG.md)

## 主要功能

- 格式转换（13）：视频转码、无损流复制、批量转码、视频/GIF 互转、MOV/MKV/WebM 与 MP4 互转等
- 压缩优化（2）：视频压缩、视频批量压缩
- 编辑处理（16）：裁剪、分割、拼接、添加/去除水印、调色、旋转翻转、尺寸调整、调速、倒放、帧率转换、加/去字幕、添加文字等
- 提取导出（21）：预览图提取、提取/替换音频、消音、音频剪辑与合并、十几种音频格式互转（MP3/WAV/M4A/FLAC/OGG 等）
- 特色玩法：Sora2 风格水印伪装
- 深色模式、中英双语、工具收藏、响应式布局

## 快速开始

```bash
npm install
npm run dev      # 开发服务器
npm run build    # 生产构建 -> dist/
```

ffmpeg.wasm 多线程需要 `SharedArrayBuffer`，托管时需配置 COOP/COEP 响应头（项目已在 `public/_headers` 内置）。受浏览器内存限制，建议处理 500MB 以内的视频。

## 技术栈

- React 18 + TypeScript + Vite 5 + Tailwind CSS 3 + React Router 6（HashRouter）
- 视频引擎：@ffmpeg/ffmpeg（ffmpeg.wasm，支持多线程）
- 许可证：MIT

## 部署

静态站点，可部署到 Cloudflare Pages（构建命令 `npm run build`，输出目录 `dist`）等任意静态托管。

## 修改记录

> 说明：修改记录仅记录文档维护变更，不计入版本更新。

| 日期 | 修改内容 |
| --- | --- |
| 2026-10-05 | README 精简为项目介绍，补充 topics 标签 |
