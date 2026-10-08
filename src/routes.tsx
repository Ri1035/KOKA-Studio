import type { ComponentType } from 'react'
import { lazy } from 'react'
import JsonParser from './tools/json-parser'
import BaseConverter from './tools/base-converter'
import TimestampConverter from './tools/timestamp-converter'
import Base64Tool from './tools/base64'
import Md5Tool from './tools/md5'
import ShaTool from './tools/sha'
import UrlTool from './tools/url'
import JwtTool from './tools/jwt'
import UuidTool from './tools/uuid'
import HtmlPreviewTool from './tools/html-preview'

/** cronstrue/i18n 体积较大，懒加载拆分 chunk */
const CrontabTool = lazy(() => import('./tools/crontab'))

/** M3 颜色 + 图像工具（依赖库较大，统一懒加载保持主包体积） */
const ColorPickerTool = lazy(() => import('./tools/color-picker'))
const ColorConverterTool = lazy(() => import('./tools/color-converter'))
const SvgTool = lazy(() => import('./tools/svg'))
const QrCodeTool = lazy(() => import('./tools/qrcode'))
const BarcodeTool = lazy(() => import('./tools/barcode'))
const ImageBase64Tool = lazy(() => import('./tools/image-base64'))
const ImageCropTool = lazy(() => import('./tools/image-crop'))
const ImageCompressTool = lazy(() => import('./tools/image-compress'))
const ImageSplitTool = lazy(() => import('./tools/image-split'))

/** M4 内容 + 位置工具（shiki/mermaid/katex 体积大，懒加载） */
const CodeToImageTool = lazy(() => import('./tools/code-to-image'))
const MarkdownTool = lazy(() => import('./tools/markdown'))
const MermaidTool = lazy(() => import('./tools/mermaid'))
const LatexTool = lazy(() => import('./tools/latex'))
const GeoHashTool = lazy(() => import('./tools/geohash'))

/** 工具分类（与侧边栏导航一致） */
export const CATEGORIES = ['开发工具', '时间工具', '颜色工具', '图像工具', '内容工具', '位置工具'] as const
export type ToolCategory = (typeof CATEGORIES)[number]

/** 工具注册项：单一数据源，驱动侧边栏、首页网格与路由 */
export interface ToolDef {
  id: string
  name: string
  path: string
  category: ToolCategory
  desc: string
  /** ready = 已实现；planned = 待实现（显示为建设中） */
  status: 'ready' | 'planned'
  component: ComponentType
}

export const TOOLS: ToolDef[] = [
  // —— 开发工具 ——
  { id: 'json-parser', name: 'JSON 解析', path: '/tools/json-parser', category: '开发工具', desc: 'JSON 格式化、压缩与校验', status: 'ready', component: JsonParser },
  { id: 'base-converter', name: '进制转换', path: '/tools/base-converter', category: '开发工具', desc: '2/8/10/16 进制互转', status: 'ready', component: BaseConverter },
  { id: 'base64', name: 'Base64 工具', path: '/tools/base64', category: '开发工具', desc: '文本与图片 Base64 编解码', status: 'ready', component: Base64Tool },
  { id: 'md5', name: 'MD5 工具', path: '/tools/md5', category: '开发工具', desc: '文本与文件 MD5 摘要', status: 'ready', component: Md5Tool },
  { id: 'sha', name: 'SHA 哈希', path: '/tools/sha', category: '开发工具', desc: 'SHA-1/256/384/512 哈希', status: 'ready', component: ShaTool },
  { id: 'url', name: 'URL 工具', path: '/tools/url', category: '开发工具', desc: 'URL 编码解码与解析', status: 'ready', component: UrlTool },
  { id: 'jwt', name: 'JWT 工具', path: '/tools/jwt', category: '开发工具', desc: 'JWT 解码与校验', status: 'ready', component: JwtTool },
  { id: 'uuid', name: 'UUID 生成', path: '/tools/uuid', category: '开发工具', desc: '批量生成 UUID v4', status: 'ready', component: UuidTool },
  { id: 'crontab', name: 'Crontab 工具', path: '/tools/crontab', category: '开发工具', desc: '解析 cron 表达式与说明', status: 'ready', component: CrontabTool },
  { id: 'html-preview', name: 'HTML 预览', path: '/tools/html-preview', category: '开发工具', desc: 'HTML 实时渲染预览', status: 'ready', component: HtmlPreviewTool },
  { id: 'code-to-image', name: '代码转图片', path: '/tools/code-to-image', category: '开发工具', desc: '代码高亮并导出为图片', status: 'ready', component: CodeToImageTool },
  // —— 时间工具 ——
  { id: 'timestamp', name: '时间戳转换', path: '/tools/timestamp', category: '时间工具', desc: '时间戳与日期互转', status: 'ready', component: TimestampConverter },
  // —— 颜色工具 ——
  { id: 'color-picker', name: '颜色拾取', path: '/tools/color-picker', category: '颜色工具', desc: '屏幕取色与色板', status: 'ready', component: ColorPickerTool },
  { id: 'color-converter', name: '颜色转换', path: '/tools/color-converter', category: '颜色工具', desc: 'HEX/RGB/HSL/HSV/CMYK/LAB/XYZ 互转', status: 'ready', component: ColorConverterTool },
  // —— 图像工具 ——
  { id: 'svg', name: 'SVG 工具', path: '/tools/svg', category: '图像工具', desc: 'SVG 编辑、格式化与优化', status: 'ready', component: SvgTool },
  { id: 'qrcode', name: '二维码', path: '/tools/qrcode', category: '图像工具', desc: '生成自定义二维码', status: 'ready', component: QrCodeTool },
  { id: 'barcode', name: '条形码', path: '/tools/barcode', category: '图像工具', desc: '生成 EAN/UPC/Code128 条形码', status: 'ready', component: BarcodeTool },
  { id: 'image-base64', name: '图片转 Base64', path: '/tools/image-base64', category: '图像工具', desc: '图片转为 Base64 字符串', status: 'ready', component: ImageBase64Tool },
  { id: 'image-crop', name: '图片裁剪', path: '/tools/image-crop', category: '图像工具', desc: '自由裁剪与比例锁定', status: 'ready', component: ImageCropTool },
  { id: 'image-compress', name: '图片压缩', path: '/tools/image-compress', category: '图像工具', desc: '压缩图片体积并预览对比', status: 'ready', component: ImageCompressTool },
  { id: 'image-split', name: '图片分割', path: '/tools/image-split', category: '图像工具', desc: '按网格分割图片', status: 'ready', component: ImageSplitTool },
  // —— 内容工具 ——
  { id: 'markdown', name: 'Markdown 预览', path: '/tools/markdown', category: '内容工具', desc: '实时渲染 Markdown', status: 'ready', component: MarkdownTool },
  { id: 'mermaid', name: 'Mermaid 图表', path: '/tools/mermaid', category: '内容工具', desc: '绘制流程图与时序图', status: 'ready', component: MermaidTool },
  { id: 'latex', name: 'LaTeX 转图片', path: '/tools/latex', category: '内容工具', desc: '公式渲染为图片', status: 'ready', component: LatexTool },
  // —— 位置工具 ——
  { id: 'geohash', name: 'GeoHash 工具', path: '/tools/geohash', category: '位置工具', desc: '经纬度与 GeoHash 互转', status: 'ready', component: GeoHashTool },
]

export const toolByPath = (path: string): ToolDef | undefined => TOOLS.find((t) => t.path === path)
export const toolsByCategory = (category: ToolCategory): ToolDef[] => TOOLS.filter((t) => t.category === category)
export const readyCount = TOOLS.filter((t) => t.status === 'ready').length
