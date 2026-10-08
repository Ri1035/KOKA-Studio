# ARCHITECTURE.md — 项目架构、目录结构和数据组织方式

## 总体架构

单页应用（SPA），纯静态部署：

```
浏览器（React SPA）
  ├─ AppLayout：固定侧边栏（分类导航）+ 主区
  ├─ 路由：react-router-dom v7，BrowserRouter
  │    ├─ /            → Home（Hero + 工具网格）
  │    ├─ /tools/<id>  → ToolPage（ToolShell + 工具组件）
  │    └─ *            → Home
  └─ 工具层：TOOLS 注册表驱动的组件
```

## 目录结构

```
src/
  main.tsx                 入口：BrowserRouter + App
  App.tsx                  路由表：由 TOOLS 数组生成
  routes.tsx               工具注册表（单一数据源）
    ├─ TOOLS: ToolDef[]   工具定义（id/name/path/category/desc/status/component）
    ├─ CATEGORIES          6 个分类常量
    ├─ toolsByCategory()   按分类取工具
    └─ readyCount          已上线数量
  layouts/
    AppLayout.tsx          侧边栏 + Outlet 主区
  components/
    ToolShell.tsx          工具页统一外壳
    CopyButton.tsx         剪贴板复制按钮（含 fallback）
    Geometry.tsx           几何装饰（Circle/Square/Triangle）
  pages/
    Home.tsx               首页
    ToolPage.tsx           工具页容器
  tools/
    <tool-id>/
      index.tsx            工具组件（默认导出）
  index.css                Tailwind v4 入口
```

## 数据组织

- **单一数据源**：所有工具在 `routes.tsx` 的 `TOOLS` 数组中登记，侧边栏、首页网格、路由表全部由它派生，新增工具只改一处。
- **组件内状态**：工具均为无后端组件，状态使用 React `useState` / `useMemo`，无全局状态库。
- **无数据持久化**：不引入 localStorage 业务数据（仅工具内部可选使用）。

## 依赖与构建

- Vite 8 + TypeScript 6 + React 19
- Tailwind CSS v4（`@tailwindcss/vite` 插件，`src/index.css` 中 `@import "tailwindcss"`）
- 构建：`tsc -b && vite build` → `dist/`
- 部署：Cloudflare Pages（SPA 回退 `_redirects`：`/* /index.html 200`）
