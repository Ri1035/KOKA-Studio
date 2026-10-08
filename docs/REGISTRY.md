# REGISTRY.md — 组件构建、校验和分发说明

## 工具注册表（单一数据源）

所有工具在 `src/routes.tsx` 的 `TOOLS: ToolDef[]` 中登记，字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 唯一标识（URL slug） |
| `name` | string | 显示名称 |
| `path` | string | 路由路径（`/tools/<id>`） |
| `category` | ToolCategory | 分类（6 类之一） |
| `desc` | string | 一句话描述 |
| `status` | 'ready' \| 'planned' | 是否已实现 |
| `component` | ComponentType | 工具组件（planned 时为占位） |

## 派生关系

- 侧边栏导航：`toolsByCategory(category)`。
- 首页网格：按 CATEGORIES 分组渲染。
- 路由表：`App.tsx` 遍历 TOOLS 生成 `<Route>`。
- 统计：`readyCount` / `TOOLS.length`。

## 校验

- 新注册的工具必须：路径唯一、分类合法、组件默认导出且可渲染。
- `npm run build` 通过（tsc 会捕获类型错误）。
- 首页与侧边栏计数一致（单一数据源保证）。

## 分发

- 构建产物：`npm run build` → `dist/`（静态文件，无服务端逻辑）。
- 部署：Cloudflare Pages，`_redirects` 提供 SPA 回退：
  ```
  /* /index.html 200
  ```
