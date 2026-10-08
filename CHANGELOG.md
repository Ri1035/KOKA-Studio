# CHANGELOG.md — 项目版本更新记录

版本规则：`v1.0` 起步，逢 10 进 1（v1.0 → v1.1 → … → v1.9 → v2.0）。

## v1.4（2026-10-08）— M5 打磨：SEO / 暗色 / 移动端

### 新增

- **站点图标**：替换为自定义吊牌风格 SVG（黑白 + 浅灰蓝，竖长构图）；侧边栏与移动端顶栏品牌 Logo 统一换用同一图标（`src/components/Logo.tsx`）。
- **SEO 逐页落地**：新增 `usePageMeta` Hook，路由切换时动态更新 `title` / `description` / `canonical` / JSON-LD（WebApplication，免费定价标注）；首页与全部工具页文案原创化；index.html 补齐 Open Graph / Twitter / robots 元信息与站点级 WebSite 结构化数据。
- **站点地图与爬虫**：`public/sitemap.xml`（首页 + 25 个工具页）、`public/robots.txt`（Allow 全部 + Sitemap 指向）。
- **暗色模式**：侧边栏与移动端顶栏主题切换按钮；Tailwind v4 `@custom-variant dark`（class 策略）+ 全局深色覆盖（卡片、表单、代码块、Markdown 渲染区），偏好持久化到 localStorage 并在首屏防闪烁；Hero 与工具卡片保留红蓝主色与 hover 交互。
- **移动端适配**：窄屏下侧边栏收为抽屉（汉堡按钮 + 遮罩 + 滑动过渡），新增移动端顶栏（Logo + 主题切换 + 菜单）；Hero 与首页网格按断点降级字号与间距。

### 构建

- `npm run build` / `npm run lint` 通过（lint 0 错误，历史既有 20 条警告未新增）。
- 本地 CDP 复验：首页/工具页动态标题、JSON-LD、暗色切换（背景 #161617）、移动端抽屉均通过。

## v1.3（2026-10-08）— M4 内容 + 位置组

### 新增

- 5 个工具上线（**全部 25/25 工具上线**）：
  - 代码转图片：shiki（VS Code 同款引擎）语法高亮 + 20 种语言 / 6 种主题，html-to-image 导出 2× 高清 PNG
  - Markdown 预览：react-markdown + GFM（表格/任务列表/删除线），实时渲染
  - Mermaid 图表：flowchart / sequence / class / state / gantt / pie 六类预设，渲染 SVG 可下载
  - LaTeX 转图片：KaTeX 排版引擎，块级/行内公式切换，6 个常用公式预设，导出 PNG
  - GeoHash 工具：经纬度 ↔ GeoHash 互转（原生算法），精度 1-12 位可调，显示覆盖范围

### 依赖

- 新增：shiki、html-to-image、react-markdown、remark-gfm、mermaid、katex、@types/katex。

### 构建

- `npm run build` 通过（tsc + vite）；主包 312.82 kB（gzip 95.95 kB）。
- shiki/mermaid 语言包与图类型引擎自动拆分为按需 chunk（最大 elk 布局 1.46 MB gzip 456 kB，仅访问对应图表时加载），`chunkSizeWarningLimit` 调整为 1500 并注明原因。

## v1.2（2026-10-08）— M3 颜色 + 图像组

### 新增

- 9 个工具上线（已上线 20/25）：
  - 颜色拾取：EyeDropper 屏幕取色 + 常用色板 + 多格式色值展示
  - 颜色转换：HEX/RGB/HSL/HSV/CMYK/LAB/XYZ 任意互转（D65/sRGB 标准算法，自动识别输入格式）
  - 二维码：内容 / 尺寸 / 纠错级别（L/M/Q/H）/ 前景背景色，qrcode 库生成 PNG
  - 条形码：CODE128/EAN13/EAN8/UPC/ITF14/CODE39/CODE93/Codabar，JsBarcode 生成 PNG
  - 图片转 Base64：data URL + 纯 Base64 双复制，尺寸与体积信息
  - 图片裁剪：react-easy-crop 自由裁剪 / 比例锁定（1:1/4:3/3:2/16:9/9:16）
  - 图片压缩：browser-image-compression Web Worker 本地压缩，质量/体积可调，压缩率对比
  - 图片分割：1-10 行列网格分割，分块预览 + 一键全部下载
  - SVG 工具：源码编辑 / XML 格式化 / SVGO 优化（多遍），实时预览与体积对比

### 依赖

- 新增：qrcode、jsbarcode、react-easy-crop、browser-image-compression、svgo、@types/qrcode。

### 构建

- `npm run build` 通过（tsc + vite，72 模块）；主包 311.83 kB（gzip 95.59 kB）。
- 全部新工具按工具维度懒加载（独立 chunk）；SVGO chunk 约 563 kB（gzip 166 kB）为按需加载，不阻塞首屏，`chunkSizeWarningLimit` 调整为 600 并注明原因。

## v1.1（2026-10-08）— M2 开发工具组

### 新增

- 8 个开发工具上线（已上线 11/25）：
  - Base64 工具：文本编解码（UTF-8 安全）+ 图片转 data URL
  - MD5 工具：文本与文件摘要（spark-md5）
  - SHA 哈希：SHA-1/256/384/512，Web Crypto 原生，文本 + 文件
  - URL 工具：编码 / 解码 / 完整解析（含查询参数拆分）
  - JWT 工具：三段式解码、时间字段计算（iat/nbf/exp）
  - UUID 生成：批量生成（1-100 条，大小写切换），crypto.randomUUID
  - Crontab 工具：表达式解析 + 中文描述（cronstrue）+ 未来 5 次执行时间
  - HTML 预览：iframe sandbox 实时渲染 + 刷新/恢复示例

### 依赖

- 新增：spark-md5、cron-parser、cronstrue、@types/spark-md5。

### 构建

- `npm run build` 通过（tsc + vite，62 模块，产物 dist/）。

## v1.0（2026-10-08）— M1 骨架 + 首批工具

### 新增

- 初始化 Vite + React 19 + TypeScript + Tailwind CSS v4 项目。
- 几何大胆风设计系统落地：侧边栏、Hero、工具卡片、ToolShell、CopyButton、几何装饰组件。
- 工具注册表 `routes.tsx`：25 个工具全部登记（6 分类），驱动侧边栏 / 首页 / 路由。
- 已上线工具 3 个：
  - JSON 解析（格式化 / 压缩 / 错误定位 / 复制）
  - 进制转换（2/8/10/16 互转，BigInt 精确支持大数与负数）
  - 时间戳转换（秒/毫秒自动识别，本地/UTC/ISO/相对时间，日期反算）
- 项目文档：AGENTS.md / README.md / DESIGN.md / TODO.md / docs/ 全量。
- 自定义 favicon（几何风格）。

### 构建

- `npm run build` 通过（tsc + vite，34 模块，产物 dist/）。

### 部署

- GitHub 仓库：Ri1035/toolbox（main 分支，4 次小步提交）。
- Cloudflare Pages 上线：https://toolbox-3uy.pages.dev（SPA 回退 `_redirects` 已生效，深层路由验证通过）。
