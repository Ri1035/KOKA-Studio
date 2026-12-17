import { describe, expect, it } from 'vitest'
import { computeTargetSize } from '../modules/photo/core/resize'
import { filterFilesForMode } from '../modules/photo/utils/fileFilter'
import {
  DEFAULT_DPI,
  DEFAULT_RESIZE_PX,
  DPI_PRESETS,
  RESIZE_PX_PRESETS,
  buildSpec,
  defaultSettings,
} from '../modules/photo/components/ui-settings'

describe('修改尺寸默认配置与锁定纵横比计算', () => {
  it('默认打开按像素 800×800 且锁定纵横比，DPI 预设还原为 72/96/150/300/600（默认 300）', () => {
    expect(RESIZE_PX_PRESETS).toEqual([800, 1440])
    expect(DEFAULT_RESIZE_PX).toBe(800)
    expect(defaultSettings.resizeMode).toBe('px')
    expect(defaultSettings.width).toBe(800)
    expect(defaultSettings.height).toBe(800)
    expect(defaultSettings.keepRatio).toBe(true)

    expect(DPI_PRESETS).toEqual([72, 96, 150, 300, 600])
    expect(DEFAULT_DPI).toBe(300)
    expect(defaultSettings.dpi).toBe(300)

    const spec = buildSpec('resize', defaultSettings)
    expect(spec.resize).toEqual({
      enabled: true,
      width: 800,
      height: 800,
      keepRatio: true,
      percent: undefined,
    })
  })

  it('锁定纵横比时，1:1 正方形图精确缩放到 800×800 或 1440×1440（含放大）', () => {
    expect(computeTargetSize(2000, 2000, { enabled: true, width: 800, height: 800, keepRatio: true })).toEqual({
      width: 800,
      height: 800,
    })
    expect(computeTargetSize(500, 500, { enabled: true, width: 1440, height: 1440, keepRatio: true })).toEqual({
      width: 1440,
      height: 1440,
    })
  })

  it('锁定纵横比且同时填宽高时，非正方形图等比适配目标框且不拉伸变形', () => {
    expect(computeTargetSize(1600, 1000, { enabled: true, width: 800, height: 800, keepRatio: true })).toEqual({
      width: 800,
      height: 500,
    })
    expect(computeTargetSize(1000, 1600, { enabled: true, width: 800, height: 800, keepRatio: true })).toEqual({
      width: 500,
      height: 800,
    })
    expect(computeTargetSize(1920, 1080, { enabled: true, width: 1440, height: 1440, keepRatio: true })).toEqual({
      width: 1440,
      height: 810,
    })
  })

  it('关闭锁定纵横比时，强制按填写的宽高输出', () => {
    expect(computeTargetSize(1600, 1000, { enabled: true, width: 800, height: 800, keepRatio: false })).toEqual({
      width: 800,
      height: 800,
    })
  })

  it('仅填宽或仅填高时，按原图比例推算另一边', () => {
    expect(computeTargetSize(1600, 1000, { enabled: true, width: 800, keepRatio: true })).toEqual({
      width: 800,
      height: 500,
    })
    expect(computeTargetSize(1600, 1000, { enabled: true, height: 500, keepRatio: true })).toEqual({
      width: 800,
      height: 500,
    })
  })

  it('按模式过滤拖入/粘贴的文件列表', () => {
    const png = new File(['x'], 'a.png', { type: 'image/png' })
    const gif = new File(['x'], 'b.gif', { type: 'image/gif' })
    const txt = new File(['x'], 'c.txt', { type: 'text/plain' })

    expect(filterFilesForMode('dpi', [png, gif]).accepted).toEqual([png])
    expect(filterFilesForMode('gif', [png, gif]).accepted).toEqual([gif])
    expect(filterFilesForMode('resize', [png, gif, txt]).accepted).toEqual([png, gif])
  })
})
