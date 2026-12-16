import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

export const TOOL_CATEGORIES = ['开发与编码', '图形与条码', '颜色工具', '文档与图表', '时间与位置'] as const
export type DevToolCategory = (typeof TOOL_CATEGORIES)[number]

export interface DevToolDef {
  id: string
  name: string
  category: DevToolCategory
  desc: string
  icon: string
  component: LazyExoticComponent<ComponentType>
}

export const DEV_TOOLS: DevToolDef[] = [
  // 开发与编码
  {
    id: 'json-parser',
    name: 'JSON 解析',
    category: '开发与编码',
    desc: 'JSON 格式化、压缩、校验与转义',
    icon: 'Braces',
    component: lazy(() => import('./pages/json-parser')),
  },
  {
    id: 'base-converter',
    name: '进制转换',
    category: '开发与编码',
    desc: '2 / 8 / 10 / 16 进制高精度互转',
    icon: 'Binary',
    component: lazy(() => import('./pages/base-converter')),
  },
  {
    id: 'base64',
    name: '文本 Base64',
    category: '开发与编码',
    desc: 'UTF-8 文本与文件的 Base64 编解码',
    icon: 'FileCode2',
    component: lazy(() => import('./pages/base64')),
  },
  {
    id: 'md5',
    name: 'MD5 摘要',
    category: '开发与编码',
    desc: '文本与本地文件 MD5 校验摘要',
    icon: 'Hash',
    component: lazy(() => import('./pages/md5')),
  },
  {
    id: 'sha',
    name: 'SHA 哈希',
    category: '开发与编码',
    desc: 'SHA-1 / 256 / 384 / 512 安全哈希',
    icon: 'Shield',
    component: lazy(() => import('./pages/sha')),
  },
  {
    id: 'url',
    name: 'URL 编解码',
    category: '开发与编码',
    desc: 'URL 参数拆解与编解码',
    icon: 'Link2',
    component: lazy(() => import('./pages/url')),
  },
  {
    id: 'jwt',
    name: 'JWT 解码',
    category: '开发与编码',
    desc: '本地解析 Header、Payload 与过期时间',
    icon: 'KeyRound',
    component: lazy(() => import('./pages/jwt')),
  },
  {
    id: 'uuid',
    name: 'UUID 生成',
    category: '开发与编码',
    desc: '批量生成标准 UUID v4',
    icon: 'Fingerprint',
    component: lazy(() => import('./pages/uuid')),
  },
  {
    id: 'crontab',
    name: 'Crontab 解析',
    category: '开发与编码',
    desc: 'Cron 表达式中文语义与后续执行时间',
    icon: 'Clock',
    component: lazy(() => import('./pages/crontab')),
  },
  {
    id: 'html-preview',
    name: 'HTML 预览',
    category: '开发与编码',
    desc: 'HTML / CSS 实时沙盒预览',
    icon: 'Code2',
    component: lazy(() => import('./pages/html-preview')),
  },
  // 图形与条码
  {
    id: 'qrcode',
    name: '二维码生成',
    category: '图形与条码',
    desc: '自定义尺寸、容错率与配色导出 PNG',
    icon: 'QrCode',
    component: lazy(() => import('./pages/qrcode')),
  },
  {
    id: 'barcode',
    name: '条形码生成',
    category: '图形与条码',
    desc: '生成 EAN-13 / UPC-A / CODE128 条码',
    icon: 'Barcode',
    component: lazy(() => import('./pages/barcode')),
  },
  // 颜色工具
  {
    id: 'color-picker',
    name: '颜色拾取',
    category: '颜色工具',
    desc: '屏幕取色器、对比度检查与色阶生成',
    icon: 'Pipette',
    component: lazy(() => import('./pages/color-picker')),
  },
  {
    id: 'color-converter',
    name: '颜色转换',
    category: '颜色工具',
    desc: 'HEX / RGB / HSL / HSV / CMYK / LAB 互转',
    icon: 'Palette',
    component: lazy(() => import('./pages/color-converter')),
  },
  // 文档与图表
  {
    id: 'markdown',
    name: 'Markdown 预览',
    category: '文档与图表',
    desc: 'GFM 表格、任务列表与公式排版预览',
    icon: 'FileText',
    component: lazy(() => import('./pages/markdown')),
  },
  {
    id: 'mermaid',
    name: 'Mermaid 图表',
    category: '文档与图表',
    desc: '流程图、时序图、类图绘制与导出 SVG',
    icon: 'GitBranch',
    component: lazy(() => import('./pages/mermaid')),
  },
  {
    id: 'latex',
    name: 'LaTeX 公式转图',
    category: '文档与图表',
    desc: 'KaTeX 数学公式渲染与高清 PNG 导出',
    icon: 'Sigma',
    component: lazy(() => import('./pages/latex')),
  },
  {
    id: 'code-to-image',
    name: '代码转图片',
    category: '文档与图表',
    desc: 'Shiki 语法高亮卡片与高清图导出',
    icon: 'TerminalSquare',
    component: lazy(() => import('./pages/code-to-image')),
  },
  // 时间与位置
  {
    id: 'timestamp',
    name: '时间戳转换',
    category: '时间与位置',
    desc: '秒 / 毫秒时间戳与本地 / UTC 互转',
    icon: 'Timer',
    component: lazy(() => import('./pages/timestamp-converter')),
  },
  {
    id: 'geohash',
    name: 'GeoHash 编码',
    category: '时间与位置',
    desc: '经纬度与 GeoHash 网格范围互转',
    icon: 'MapPin',
    component: lazy(() => import('./pages/geohash')),
  },
]

export function getDevToolById(id: string): DevToolDef | undefined {
  return DEV_TOOLS.find((t) => t.id === id)
}
