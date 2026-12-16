import { describe, expect, it } from 'vitest'
import { DEV_TOOLS, TOOL_CATEGORIES, getDevToolById } from '../modules/tools/routes'
import {
  CODE_LANGUAGES,
  CODE_THEMES,
  highlightCodeSnippet,
} from '../modules/tools/lib/shikiHighlighter'
import { buildSpec, defaultSettings } from '../modules/photo/components/ui-settings'
import {
  blobToTransferFile,
  isTransferableImageName,
  useWorkbenchTransfer,
} from '../shared/workbenchTransfer'

describe('统一工作台注册与去重检查', () => {
  it('开发工具包含 20 项去重工具且 ID 唯一、无图片重复项', () => {
    expect(DEV_TOOLS.length).toBe(20)
    const ids = DEV_TOOLS.map((t) => t.id)
    expect(new Set(ids).size).toBe(20)
    expect(ids).not.toContain('image-compress')
    expect(ids).not.toContain('image-crop')
    expect(ids).not.toContain('image-base64')
    expect(ids).not.toContain('image-split')
    expect(ids).not.toContain('svg')
    for (const t of DEV_TOOLS) {
      expect(TOOL_CATEGORIES).toContain(t.category)
      expect(getDevToolById(t.id)).toBe(t)
    }
  })

  it('图片工坊新增网格切图与 SVG 模式均可合法构建任务规约', () => {
    expect(buildSpec('split', defaultSettings).mode).toBe('split')
    expect(buildSpec('svg', defaultSettings).mode).toBe('svg')
  })

  it('跨工作台文件流转总线按目标一次性消费并识别可流转图像格式', () => {
    expect(isTransferableImageName('frame_01.png')).toBe(true)
    expect(isTransferableImageName('clip.webp')).toBe(true)
    expect(isTransferableImageName('output.mp4')).toBe(false)

    const store = useWorkbenchTransfer.getState()
    const f1 = blobToTransferFile(new Blob(['a']), 'a.png')
    const f2 = blobToTransferFile(new Blob(['b']), 'b.jpg')
    const f3 = blobToTransferFile(new Blob(['c']), 'c.webp')
    expect(f2.type).toBe('image/jpeg')

    store.sendManyToCollage([f1, f3])
    store.sendToEraser(f2)
    expect(useWorkbenchTransfer.getState().consumeCollageFiles()).toEqual([f1, f3])
    expect(useWorkbenchTransfer.getState().consumeCollageFiles()).toEqual([])
    expect(useWorkbenchTransfer.getState().consumeEraserFile()).toBe(f2)
    expect(useWorkbenchTransfer.getState().consumeEraserFile()).toBeNull()
  })

  it('精简版 Shiki 高亮器支持全部 20 种配置语言与 6 套主题', async () => {
    for (const [lang] of CODE_LANGUAGES) {
      const res = await highlightCodeSnippet('const n = 1;', lang, 'github-dark')
      expect(res.html).toContain('<pre')
    }
    for (const theme of CODE_THEMES) {
      const res = await highlightCodeSnippet('const n = 1;', 'typescript', theme)
      expect(res.html).toContain('<pre')
      expect(res.bg).toMatch(/^#/)
    }
  })
})
