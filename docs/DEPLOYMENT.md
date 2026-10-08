# DEPLOYMENT.md — 部署说明

## 部署目标

- 仓库：GitHub `Ri1035/toolbox`（公开）
- 托管：Cloudflare Pages
- 构建命令：`npm run build`
- 产物目录：`dist`
- 分支：合入 `main` 后部署

## 本地构建

```bash
npm ci
npm run build
```

产物校验：

- `dist/index.html` 存在且引用正确的资源路径。
- 运行 `npm run preview` 本地冒烟测试（首页与工具页可达）。

## SPA 回退

Cloudflare Pages 需要支持浏览器直接访问 `/tools/json-parser` 等路径。在 `public/` 下放置 `_redirects`：

```
/* /index.html 200
```

## 部署方式

### 方式一：GitHub 集成（推荐）

Cloudflare Pages 控制台创建项目 → 连接 GitHub 仓库 → 配置：

- 构建命令：`npm run build`
- 输出目录：`dist`

推送 `main` 即自动构建部署。

### 方式二：Wrangler CLI（手动）

```bash
# CLOUDFLARE_API_TOKEN 走环境变量
npx wrangler pages project create toolbox
npx wrangler pages deploy dist --project-name=toolbox
```

## 验证

部署后检查：

1. 首页可访问，样式正常（几何大胆风）。
2. 三个已上线工具可交互（输入 → 输出 → 复制）。
3. 直接访问 `/tools/json-parser` 等深层路径不 404（SPA 回退生效）。
4. 控制台无报错（F12 检查）。
