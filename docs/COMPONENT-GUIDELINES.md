# COMPONENT-GUIDELINES.md — 组件开发、样式、依赖和无障碍规范

## 组件开发规范

1. 组件默认导出，函数式组件 + hooks。
2. 组件文件命名：`PascalCase.tsx`；工具目录：`src/tools/<tool-id>/index.tsx`。
3. 内部状态用 `useState` / `useMemo`，避免不必要的 `useEffect`。
4. 每个工具组件必须是**纯前端**实现，禁止引入后端请求。
5. 新工具需要完整自验证：正常输入、边界输入（空、非法、极大值）、复制功能。

## 样式规范（geometric-bold）

- 只用 Tailwind 工具类，不写自定义 CSS（除几何三角形等必要内联样式）。
- 配色限制：黑/白/红（red-500）/蓝（blue-600），禁用渐变、阴影、柔和色。
- 标题 `font-black` + `text-4xl` 起；数值与代码 `font-mono`。
- 卡片、输入框统一 `border-2 border-black`，hover 翻转规则见 DESIGN.md。
- 中文文案，简洁直接；不留 AI 水印或生成标识。

## 依赖规范

- 新增第三方依赖前先确认：MIT 等宽松许可、纯浏览器可用、体积合理。
- 优先使用浏览器原生 API（Web Crypto、FileReader、URL、EyeDropper、clipboard 等）。
- 依赖版本锁定在 package.json，禁止无关依赖。

## 无障碍规范

- 所有输入控件带 `<label>`（`htmlFor` 关联 id）。
- 按钮用 `<button type="button">`，可点击区域 ≥ 44×44px（移动端）。
- 纯装饰几何元素加 `aria-hidden="true"`；图标按钮提供 `aria-label`。
- 颜色不作为唯一信息载体（配合文字/形状）。
- 焦点可见：输入框 focus 边框变蓝。

## 校验

- 提交前运行 `npm run build`（tsc 类型检查 + vite 构建）与 `npm run lint`。
- 构建通过视为组件可合并；构建失败禁止提交。
