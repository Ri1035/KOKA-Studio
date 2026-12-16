import { describe, expect, it } from 'vitest'
import { DEV_TOOLS, TOOL_CATEGORIES, getDevToolById } from '../modules/tools/routes'
import { buildSpec, defaultSettings } from '../modules/photo/components/ui-settings'
import { useWorkbenchTransfer } from '../shared/workbenchTransfer'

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

  it('跨工作台文件流转总线按目标一次性消费', () => {
    const store = useWorkbenchTransfer.getState()
    const f1 = new File(['a'], 'a.png', { type: 'image/png' })
    const f2 = new File(['b'], 'b.png', { type: 'image/png' })
    store.sendToCollage(f1)
    store.sendToEraser(f2)
    expect(useWorkbenchTransfer.getState().consumeCollageFiles()).toEqual([f1])
    expect(useWorkbenchTransfer.getState().consumeCollageFiles()).toEqual([])
    expect(useWorkbenchTransfer.getState().consumeEraserFile()).toBe(f2)
    expect(useWorkbenchTransfer.getState().consumeEraserFile()).toBeNull()
  })
})
