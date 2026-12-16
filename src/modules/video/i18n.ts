export type Lang = 'zh'

const dict = {
  appName: '音视频工坊',
  tagline: '格式转换、压缩剪辑与音频提取全部在本地完成，文件不上传',
  allTools: '全部工具',
  favorites: '我的收藏',
  search: '搜索 52 个音视频工具…',
  upload: '点击或拖拽音视频文件到这里',
  uploadSub: '支持常见视频与音频格式，本地浏览器完成处理',
  processing: '处理中…',
  download: '下载文件',
  downloadAll: '全部下载',
  start: '开始处理',
  back: '返回音视频工坊',
  reset: '重置',
  quality: '音频质量',
  outputFormat: '输出格式',
  resolution: '分辨率',
  keepOriginal: '保持原始',
  loadingEngine: '正在加载引擎…',
  engineReady: '引擎就绪',
  toolsCount: '个工具',
  done: '处理完成',
} as const

export type I18nKey = keyof typeof dict

const t = (key: I18nKey): string => dict[key]

export function useI18n() {
  return { lang: 'zh' as const, t }
}
