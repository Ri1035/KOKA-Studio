import {
  Code2,
  Crop,
  Film,
  Gauge,
  Grid3X3,
  Maximize2,
  Minimize2,
  PenTool,
  RefreshCw,
  SlidersHorizontal,
  Target,
  Type,
  Wand2,
  type LucideIcon,
} from 'lucide-react'
import type { ModeId } from '../core/types'

export interface ModeMeta {
  id: ModeId
  label: string
  group: string
  desc: string
  icon: LucideIcon
}

export const MODE_GROUPS: { label: string; modes: ModeMeta[] }[] = [
  {
    label: '尺寸',
    modes: [
      {
        id: 'resize',
        label: '修改尺寸',
        group: '尺寸',
        desc: '按像素或比例高质量缩放，默认锁定纵横比不拉伸',
        icon: Maximize2,
      },
      {
        id: 'dpi',
        label: '修改 DPI',
        group: '尺寸',
        desc: '无损同步写入多段分辨率元数据，兼容打印与设计软件',
        icon: Gauge,
      },
      {
        id: 'clip',
        label: '图片裁剪',
        group: '尺寸',
        desc: '在画布上拖拽选区或按常用比例精确批量裁剪',
        icon: Crop,
      },
      {
        id: 'split',
        label: '网格切图',
        group: '尺寸',
        desc: '将图片均匀切分为九宫格或自定义行列切片',
        icon: Grid3X3,
      },
    ],
  },
  {
    label: '压缩',
    modes: [
      {
        id: 'compress',
        label: '图片压缩',
        group: '压缩',
        desc: '通过 WebAssembly 本地编码在画质与体积间取得平衡',
        icon: Minimize2,
      },
      {
        id: 'target-size',
        label: '指定大小',
        group: '压缩',
        desc: '自动二分调节压缩质量与尺寸逼近目标 KB / MB',
        icon: Target,
      },
      {
        id: 'gif',
        label: 'GIF 压缩',
        group: '压缩',
        desc: '保留动图帧数与循环，按强度或目标体积无上传压缩',
        icon: Film,
      },
    ],
  },
  {
    label: '格式',
    modes: [
      {
        id: 'convert',
        label: '格式转换',
        group: '格式',
        desc: 'JPG / PNG / WebP / AVIF / HEIC 批量高速互转',
        icon: RefreshCw,
      },
      {
        id: 'base64',
        label: 'Base64',
        group: '格式',
        desc: '图片与 Base64 Data URL 互转及即时预览',
        icon: Code2,
      },
      {
        id: 'svg',
        label: 'SVG 工具',
        group: '格式',
        desc: 'SVG 源码美化、SVGO 深度压缩优化与实时预览',
        icon: PenTool,
      },
    ],
  },
  {
    label: '美化',
    modes: [
      {
        id: 'watermark',
        label: '图片水印',
        group: '美化',
        desc: '在画布实时预览文字水印位置、字号、透明度与颜色',
        icon: Type,
      },
      {
        id: 'filter',
        label: '图片滤镜',
        group: '美化',
        desc: '实时预览亮度、对比度、饱和度与高斯模糊效果',
        icon: SlidersHorizontal,
      },
    ],
  },
  {
    label: '抠图',
    modes: [
      {
        id: 'remove-bg',
        label: '智能抠图',
        group: '抠图',
        desc: '浏览器本地 AI 模型自动去除背景或替换纯色/渐变底',
        icon: Wand2,
      },
    ],
  },
]

export const MODE_META: Record<ModeId, ModeMeta> = Object.fromEntries(
  MODE_GROUPS.flatMap((g) => g.modes.map((m) => [m.id, m])),
) as Record<ModeId, ModeMeta>
