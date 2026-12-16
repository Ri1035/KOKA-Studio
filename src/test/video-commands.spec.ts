import { describe, expect, it } from 'vitest'
import { generateFFmpegArgs } from '../modules/video/lib/ffmpegCommands'
import { TOOLS } from '../modules/video/data/tools'

describe('音视频工具注册表与命令生成', () => {
  it('注册表包含 52 个工具且无重复 ID', () => {
    expect(TOOLS.length).toBe(52)
    const ids = new Set(TOOLS.map((t) => t.id))
    expect(ids.size).toBe(52)
  })

  it('0.25x 慢放正确串联双 atempo=0.5 且无强制音轨流报错', () => {
    const args = generateFFmpegArgs('speed', 'in.mp4', 'out.mp4', { speed: '0.25' })
    expect(args).toContain('setpts=4.0000*PTS')
    expect(args).toContain('atempo=0.5,atempo=0.5')
    expect(args).not.toContain('-filter_complex')
  })

  it('WebM / OGG 降级路径使用稳定的 VP8 / Vorbis 编码器', () => {
    const webm = generateFFmpegArgs('to-webm', 'in.mp4', 'out.webm')
    expect(webm).toContain('libvpx')
    expect(webm).toContain('libvorbis')
    const ogg = generateFFmpegArgs('to-ogg', 'in.mp3', 'out.ogg')
    expect(ogg).toContain('libvorbis')
  })

  it('旋转与静音生成预期滤镜参数', () => {
    expect(generateFFmpegArgs('rotate', 'a.mp4', 'b.mp4', { angle: '180' })).toContain('transpose=1,transpose=1')
    expect(generateFFmpegArgs('mute', 'a.mp4', 'b.mp4')).toContain('-an')
  })
})
