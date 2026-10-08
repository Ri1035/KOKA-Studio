# AGENTS.md — 项目协作与代码开发规范

本文件是本项目所有协作者（含 AI 助手）必须遵守的开发规范。

## 项目身份

- 项目名：TOOLBOX（开发者在线工具集）
- 仓库：GitHub `Ri1035/toolbox`，公开
- 部署：Cloudflare Pages，构建命令 `npm run build`，产物目录 `dist`，合入 `main` 后可部署
- Git 提交作者邮箱：`koka2996978242@outlook.com`

## 开发准则

1. **开工前先检索**：复杂或陌生任务先检索开源方案、免费资源、现有 skills，不超过 1-2 轮；简单任务直接开工。长任务先做计划，避免上下文淹没。
2. **一次只完成指定任务**：不擅自扩展范围、不改动任务外文件。完成指定任务所必需的辅助动作（装依赖、建部署目录等）不算越界。
3. **密钥安全**：token / 密钥一律走环境变量，禁止硬编码、禁止写入任何提交文件。
4. **去除 AI 水印**：页面不留"由 AI 生成"类标识；代码与注释不留 AI 署名或生成痕迹。
5. **自验证并报告**：每次完成后自验证（构建 / lint / 测试）并报告结果与版本。
6. **版本规范**：版本按 `v1.0` 逢 10 进 1（v1.0 → v1.1 → … → v1.9 → v2.0）。禁止 `v1.0.0`、`1.11.0` 等多段版本号。
7. **Git 规范**：小步提交、语义化提交信息（feat/fix/docs/chore/refactor），版本管理与日志记录（CHANGELOG.md、TODO.md）必须随任务更新。
8. **默认直接执行**：不反复请示。仅当操作不可逆、影响账户或他人数据、或超出任务范围时先询问。
9. **禁止臆造**：禁止臆造功能、跳过验证或假装完成。
10. **README 定位**：README 只做项目介绍，不放核心信息；重要文件放入 `docs/` 下沉文件夹归类存放。

## 技术栈

- Vite + React 19 + TypeScript + Tailwind CSS v4（@tailwindcss/vite）
- 路由：react-router-dom v7（BrowserRouter）
- 纯前端，无后端依赖，所有工具在浏览器本地运行

## 目录结构

```
src/
  main.tsx            入口（BrowserRouter）
  App.tsx             路由表（由 TOOLS 配置驱动）
  routes.tsx          工具注册清单（单一数据源）
  layouts/            布局组件（侧边栏 + 主区）
  components/         共享组件（ToolShell / CopyButton / Geometry）
  pages/              页面（Home / ToolPage）
  tools/<tool-id>/    工具实现（每个工具一个目录）
docs/                 项目文档
```

## 新增一个工具

1. 在 `src/tools/<id>/index.tsx` 实现组件（默认导出）。
2. 在 `src/routes.tsx` 的 `TOOLS` 数组中注册（分类、名称、描述、状态）。
3. 构建验证 `npm run build`。
4. 更新 CHANGELOG.md 与 TODO.md，小步提交。
