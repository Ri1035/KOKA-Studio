# CHANGELOG.md — 项目版本更新记录

版本规则：`v1.0` 起步，逢 10 进 1（v1.0 → v1.1 → … → v1.9 → v2.0）。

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
