# PAGE-STRUCTURE.md — 网站页面和组件详情页结构说明

## 全站页面

| 路径 | 页面 | 说明 |
|---|---|---|
| `/` | 首页 | Hero（黑底大字 + 几何装饰）+ 按分类的工具网格 + 页脚 |
| `/tools/<tool-id>` | 工具页 | ToolShell（红方块 + 超大标题 + 描述）+ 工具功能区 |
| 其他 | 回退 | 路由 `*` 回退到首页 |

## 首页结构

```
<section hero>            黑底，几何装饰（蓝圆/红方/蓝三角绝对定位重叠）
  ├─ 角标条               「25 TOOLS · 6 CATEGORIES」（红底白字）
  ├─ 标题                 DEV TOOLBOX（text-6xl/8xl font-black）
  ├─ 描述                 一句话定位
  └─ 统计块               已上线 N · 规划中 M
</section>
<section 工具网格>         按 CATEGORIES 分组
  ├─ 分组标题             红方块 + 分类名 + 数量
  └─ 工具卡片 grid        白底黑边，hover 整卡变红，右上角蓝方块
</section>
<footer>                  版本信息 · 本地运行声明
```

## 工具页结构（ToolShell）

```
<header>
  ├─ 红方块（装饰）
  ├─ 标题   text-4xl/6xl font-black
  └─ 描述   灰色辅助文字
</header>
<section>   border-2 border-black rounded-xl，工具功能区
```

## 工具功能页（v1.0）

### JSON 解析

- 输入 textarea（等宽字体）→ 按钮：格式化 / 压缩 → 错误定位提示（第 N 行第 M 列）→ 输出 pre（黑底白字）+ 复制 + 统计（字节/行数）。

### 进制转换

- 数值输入 → 源进制下拉（2/8/10/16）→ 目标进制下拉 → 结果黑底大字号（BigInt 精确）+ 复制 + 示例快捷按钮。

### 时间戳转换

- 顶部黑底实时"当前时间戳"条。
- 模式切换：时间戳→日期（秒/毫秒自动识别，展示本地/UTC/ISO/相对时间/年份，逐项复制）；日期→时间戳（datetime-local 输入，输出秒/毫秒）。
