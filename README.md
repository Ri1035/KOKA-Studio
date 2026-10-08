# TOOLBOX — 开发者在线工具集

面向开发者的在线工具集：JSON 解析、进制转换、时间戳、编码哈希、颜色、图像与文档工具。全部工具在浏览器本地运行，不上传任何数据，免费使用。

## 技术栈

- **框架**：Vite + React 19 + TypeScript
- **样式**：Tailwind CSS v4（几何大胆风：纯色块、超大字体、无渐变无阴影）
- **路由**：react-router-dom v7
- **部署**：Cloudflare Pages（构建 `npm run build` → `dist`）

## 快速开始

```bash
npm install
npm run dev      # 本地开发
npm run build    # 生产构建，产物在 dist/
npm run lint     # 代码检查
npm run preview  # 预览构建产物
```

## 功能

- 已上线（v1.2，20 个）：JSON 解析、进制转换、时间戳转换、Base64、MD5、SHA、URL、JWT、UUID、Crontab、HTML 预览、颜色拾取、颜色转换、SVG、二维码、条形码、图片转 Base64、图片裁剪、图片压缩、图片分割
- 规划中（5 个）：代码转图片、Markdown 预览、Mermaid 图表、LaTeX 转图片、GeoHash（共 25 个工具）

## 项目文档

详细规范见 `docs/` 目录与根目录 `AGENTS.md`、`DESIGN.md`、`CHANGELOG.md`、`TODO.md`。
