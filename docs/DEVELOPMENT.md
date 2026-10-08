# DEVELOPMENT.md — 项目开发和组件发布流程

## 开发流程

1. 从 `main` 拉取最新代码。
2. 实现功能或修复，遵循 AGENTS.md 开发准则。
3. 自验证：
   ```bash
   npm run lint    # 代码检查
   npm run build   # 类型检查 + 生产构建
   ```
4. 更新 `CHANGELOG.md`（新增/修复条目）与 `TODO.md`（勾选完成项）。
5. 小步提交：
   ```bash
   git add <相关文件>
   git commit -m "feat: 新增 XXX 工具"
   ```
6. 推送 `main`，触发 Cloudflare Pages 自动部署（或手动部署）。

## 提交信息规范

- `feat:` 新功能 / 新工具
- `fix:` 缺陷修复
- `docs:` 文档变更
- `chore:` 构建、依赖、杂项
- `refactor:` 重构

一次提交只做一件事，提交信息用简洁的祈使句。

## 新工具发布流程

1. 在 `src/tools/<tool-id>/index.tsx` 实现组件。
2. 在 `src/routes.tsx` 注册（分类、名称、描述，`status: 'ready'`）。
3. 本地 `npm run dev` 冒烟测试：输入 → 输出 → 复制。
4. `npm run lint && npm run build` 通过。
5. 更新 CHANGELOG / TODO，提交推送。

## 环境

- Node.js ≥ 22.19（项目开发基线）。
- npm 作为包管理器。
- 密钥一律走环境变量，禁止写入代码或提交文件。
