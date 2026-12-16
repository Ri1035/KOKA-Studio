# KOKA Studio

> 纯前端本地多媒体与开发者工作台：集图片批处理、框选消除与贴纸、在线拼图与长图、音视频转换剪辑、开发编码与图表工具于一体，所有运算在浏览器内本地完成，文件绝不上传。

## 主要功能

- **图片工坊**：修改 DPI（800 / 1440 预设）、修改尺寸、可视化裁剪、网格切图、固定质量/指定大小压缩、JPG/PNG/WebP/AVIF 互转、Base64、SVGO 优化、GIF 压缩、文字水印、滤镜、本地智能抠图与背景替换。
- **框选消除**：快速本地多尺度 PatchMatch 与 AI 精细（LaMa ONNX）双引擎消除，框外像素无损保留；支持与拼图工坊互通的浮动贴纸图层与本地模型缓存管理。
- **拼图工坊**：1~16 张图片网格拼图（207 套预设布局 + 原图比例拼图）、无缝拼接、自由文字图层、水印模板、共享本地素材库与素材编辑器、长拼图交叉渐变与切片导出。
- **音视频工坊**：基于 `ffmpeg.wasm` 多线程内核与浏览器原生 WebCodecs，提供 52 项本地音视频格式转换、压缩、裁剪、拼接、去/加水印、调色、字幕与音频提取工具，支持处理中断取消。
- **开发工具**：20 款按需懒加载工具，涵盖 JSON 解析、进制转换、文本 Base64、MD5/SHA、URL/JWT/UUID、Crontab、HTML 预览、代码转图片、时间戳、GeoHash、颜色拾取/转换、二维码、条形码、Markdown/Mermaid/LaTeX。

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
| `main` | KOKA Studio 主分支（五合一统一工作台） | 当前启用，部署至生产站点 |
| `legacy/photo-toolkit` | 原「泡泡图片工坊」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
| `legacy/pingtu` | 原「拼图工坊」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
| `legacy/videokit-clone` | 原「音视频工坊」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
| `legacy/toolbox` | 原「TOOLBOX 开发者工具」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
| `legacy/koka-eraser` | 原「KOKA-Eraser 框选消除」独立仓库历史存档 | 仅归档，不启用 / 不部署 |
