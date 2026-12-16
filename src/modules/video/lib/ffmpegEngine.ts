/**
 * FFmpeg.wasm 引擎封装（v6 性能版）
 * core.js 本地自托管（同源稳定），wasm 从 CDN 直接加载（避开 CF 25MB 限制）
 * 多 CDN fallback + 详细错误诊断
 *
 * v6 变更：
 * 优先加载 **多线程内核 @ffmpeg/core-mt**，编码速度实测约 1.8x（10s/720×1280 素材，
 * 转码 47.0s→25.1s、缩放 18.4s→10.3s、转 GIF 2.46s→1.43s）。
 * 多线程依赖 SharedArrayBuffer，即页面必须处于 crossOriginIsolated（COOP/COEP，
 * 由 vite 配置与 public/_headers 提供）；不具备时自动回退到单线程内核，功能不受影响。
 *
 * v5 变更：
 * 1. LOCAL_CORE_URL 改为带 origin 的绝对 URL —— 修复 Vite dev 下 core.js 加载失败
 * 2. runFFmpegTask 结束后移除 progress/log 监听器 —— 修复单例监听器累积（内存泄漏 + 进度串扰）
 */
import { FFmpeg } from '@ffmpeg/ffmpeg'
import { fetchFile, toBlobURL } from '@ffmpeg/util'

let ffmpegInstance: FFmpeg | null = null
let loadPromise: Promise<void> | null = null
let loadFailed = false
let cancelRequested = false

export const FFMPEG_CANCELLED_MESSAGE = '已取消处理'

export function isCancelledError(err: unknown): boolean {
  return err instanceof Error && err.message === FFMPEG_CANCELLED_MESSAGE
}

/** 强制终止当前正在运行的 FFmpeg 实例并复位单例状态 */
export function cancelCurrentFFmpeg(): void {
  cancelRequested = true
  try {
    ffmpegInstance?.terminate()
  } catch {
    /* ignore */
  }
  ffmpegInstance = null
  loadPromise = null
  loadFailed = false
}

const FFMPEG_CORE_VERSION = '0.12.10'

// core.js 本地自托管（esm版本，110KB，同源无跨域问题）
// 注意：必须用esm版本，因为ffmpeg.wasm的worker是type:"module"，umd版本没有default export
//
// ⚠️ 必须使用「带 origin 的绝对 URL」，不能写 '/ffmpeg-core/ffmpeg-core.js'：
// Vite 开发服务器会把 worker 内的 import(url) 改写为 import(__vite__injectQuery(url, 'import'))，
// 即请求变成 '/ffmpeg-core/ffmpeg-core.js?import'；而 Vite 的 servePublicMiddleware 对
// isImportRequest（?import）的请求直接 next()，public 目录文件不再命中，
// 最终落到 SPA fallback 返回 index.html（Content-Type: text/html），动态 import 失败：
//   TypeError: Failed to fetch dynamically imported module: .../ffmpeg-core.js?import=
// injectQuery 对不以 './' 或 '/' 开头的绝对 URL 会原样返回，所以这里必须拼上 origin。
const LOCAL_CORE_URL = new URL('/ffmpeg-core/ffmpeg-core.js', globalThis.location.origin).href

// 多线程内核（优先）：core.js + pthread worker 本地自托管（合计仅 ~130KB），
// wasm 因超出 Cloudflare Pages 单文件 25MiB 限制仍走 CDN。
// 使用前提：页面 crossOriginIsolated 且存在 SharedArrayBuffer，否则本段会被跳过。
const LOCAL_MT_CORE_URL = new URL('/ffmpeg-core-mt/ffmpeg-core.js', globalThis.location.origin).href
const LOCAL_MT_WORKER_URL = new URL('/ffmpeg-core-mt/ffmpeg-core.worker.js', globalThis.location.origin).href

// wasm CDN 列表（esm路径，wasm文件与umd版本相同）
const WASM_CDNS = [
  `https://unpkg.com/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
  `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
  `https://fastly.jsdelivr.net/npm/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
]

// 多线程内核的 wasm CDN 列表（@ffmpeg/core-mt 与 @ffmpeg/core 同版本，体积相当）
const MT_WASM_CDNS = [
  `https://unpkg.com/@ffmpeg/core-mt@${FFMPEG_CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
  `https://cdn.jsdelivr.net/npm/@ffmpeg/core-mt@${FFMPEG_CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
  `https://fastly.jsdelivr.net/npm/@ffmpeg/core-mt@${FFMPEG_CORE_VERSION}/dist/esm/ffmpeg-core.wasm`,
]

// 完整 CDN fallback（core+wasm 都从 CDN esm版本）
const FULL_CDNS = [
  `https://unpkg.com/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm`,
  `https://cdn.jsdelivr.net/npm/@ffmpeg/core@${FFMPEG_CORE_VERSION}/dist/esm`,
]

function formatError(e: any): string {
  if (!e) return '未知错误（null/undefined）'
  if (e.message) return e.message
  if (typeof e === 'string') return e
  try { return JSON.stringify(e) } catch { return String(e) }
}

export async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance?.loaded && !loadFailed) return ffmpegInstance

  if (loadFailed) {
    loadFailed = false
    loadPromise = null
    ffmpegInstance = null
  }

  if (loadPromise) {
    await loadPromise
    if (ffmpegInstance?.loaded) return ffmpegInstance
    throw new Error('FFmpeg 引擎加载失败，请刷新页面重试')
  }

  loadPromise = (async () => {
    let lastError: any = null
    let attempt = 0

    // === 策略0（优先）：多线程内核 core-mt，实测约 1.8x 编码加速 ===
    // 需要 SharedArrayBuffer（页面 crossOriginIsolated）；不满足则直接跳到单线程策略。
    if (checkSharedArrayBuffer()) {
      for (const wasmURL of MT_WASM_CDNS) {
        attempt++
        try {
          const ffmpeg = new FFmpeg()
          ffmpegInstance = ffmpeg
          console.log(`[ffmpeg] 尝试 ${attempt}: 多线程 core + ${wasmURL}`)

          await ffmpeg.load({
            coreURL: LOCAL_MT_CORE_URL,
            wasmURL: wasmURL,
            workerURL: LOCAL_MT_WORKER_URL,
          })

          console.log('[ffmpeg] 加载成功 ✓ (多线程 core-mt，约 1.8x 加速)')
          lastError = null
          return
        } catch (e: any) {
          lastError = e
          console.warn(`[ffmpeg] 多线程内核加载失败，回退单线程:`, formatError(e))
          ffmpegInstance = new FFmpeg()
        }
      }
    } else {
      console.warn('[ffmpeg] 未检测到 SharedArrayBuffer（缺少 COOP/COEP），使用单线程内核')
    }

    // === 策略1：本地 core.js + CDN wasm（直接 URL）===
    for (const wasmURL of WASM_CDNS) {
      attempt++
      try {
        const ffmpeg = new FFmpeg()
        ffmpegInstance = ffmpeg
        console.log(`[ffmpeg] 尝试 ${attempt}: 本地core + ${wasmURL}`)

        await ffmpeg.load({
          coreURL: LOCAL_CORE_URL,
          wasmURL: wasmURL,
        })

        console.log(`[ffmpeg] 加载成功 ✓ (本地core + CDN wasm)`)
        lastError = null
        return
      } catch (e: any) {
        lastError = e
        console.warn(`[ffmpeg] 策略1失败 (${wasmURL}):`, formatError(e))
        ffmpegInstance = new FFmpeg()
      }
    }

    // === 策略2：本地 core.js + CDN wasm（toBlobURL）===
    for (const wasmURL of WASM_CDNS.slice(0, 2)) {
      attempt++
      try {
        const ffmpeg = new FFmpeg()
        ffmpegInstance = ffmpeg
        console.log(`[ffmpeg] 尝试 ${attempt}: 本地core + toBlobURL(${wasmURL})`)

        const blobWasm = await toBlobURL(wasmURL, 'application/wasm')
        await ffmpeg.load({
          coreURL: LOCAL_CORE_URL,
          wasmURL: blobWasm,
        })

        console.log(`[ffmpeg] 加载成功 ✓ (本地core + toBlobURL wasm)`)
        lastError = null
        return
      } catch (e: any) {
        lastError = e
        console.warn(`[ffmpeg] 策略2失败:`, formatError(e))
        ffmpegInstance = new FFmpeg()
      }
    }

    // === 策略3：全部从 CDN（toBlobURL）===
    for (const baseURL of FULL_CDNS) {
      attempt++
      try {
        const ffmpeg = new FFmpeg()
        ffmpegInstance = ffmpeg
        console.log(`[ffmpeg] 尝试 ${attempt}: 全CDN toBlobURL (${baseURL})`)

        await ffmpeg.load({
          coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, 'text/javascript'),
          wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, 'application/wasm'),
        })

        console.log(`[ffmpeg] 加载成功 ✓ (全CDN)`)
        lastError = null
        return
      } catch (e: any) {
        lastError = e
        console.warn(`[ffmpeg] 策略3失败 (${baseURL}):`, formatError(e))
        ffmpegInstance = new FFmpeg()
      }
    }

    // 全部失败
    loadFailed = true
    loadPromise = null
    const errDetail = formatError(lastError)
    throw new Error(
      `FFmpeg 引擎加载失败（已尝试 ${attempt} 种方式）。\n\n` +
      `最后错误: ${errDetail}\n\n` +
      `排查建议：\n` +
      `1. 按 F12 打开控制台，查看 Console 和 Network 标签的具体错误\n` +
      `2. 确认浏览器支持 WebAssembly（Chrome/Edge/Firefox 最新版）\n` +
      `3. 检查网络是否能访问 unpkg.com / jsdelivr.net\n` +
      `4. 尝试刷新页面或清除缓存后重试\n` +
      `5. 如使用公司网络/代理，可能拦截了 wasm 文件下载`
    )
  })()

  await loadPromise
  return ffmpegInstance!
}

export interface FFmpegProgress {
  progress: number
  time: number
}

export interface FFmpegTask {
  inputFiles: { name: string; file: File | Blob }[]
  args: string[]
  outputName: string
  onProgress?: (p: FFmpegProgress) => void
  toolId?: string
}

export async function runFFmpegTask(task: FFmpegTask): Promise<Blob> {
  cancelRequested = false
  let ffmpeg: FFmpeg
  try {
    ffmpeg = await getFFmpeg()
  } catch (e: any) {
    if (cancelRequested) throw new Error(FFMPEG_CANCELLED_MESSAGE)
    throw new Error(`FFmpeg 引擎加载失败：\n${formatError(e)}`)
  }
  if (cancelRequested) throw new Error(FFMPEG_CANCELLED_MESSAGE)

  try { await ffmpeg.deleteFile(task.outputName) } catch {}

  for (const input of task.inputFiles) {
    try {
      await ffmpeg.writeFile(input.name, await fetchFile(input.file))
    } catch (e: any) {
      throw new Error(`写入输入文件失败: ${input.name} - ${e?.message || e}`)
    }
  }

  let lastLogs: string[] = []
  const onLog = ({ message }: { message: string }) => {
    lastLogs.push(message)
    if (lastLogs.length > 30) lastLogs.shift()
  }
  const onProgress = ({ progress, time }: FFmpegProgress) => {
    task.onProgress?.({ progress: Math.min(Math.max(progress, 0), 1), time })
  }

  // FFmpeg 实例是全局单例：监听器必须在本次任务结束时移除，
  // 否则每调用一次就累积一组监听器（内存泄漏），且旧任务的 onProgress 会串扰新任务的进度。
  ffmpeg.on('log', onLog)
  if (task.onProgress) ffmpeg.on('progress', onProgress)

  try {
    try {
      console.log('[ffmpeg] 执行命令:', task.args.join(' '))
      const exitCode = await ffmpeg.exec(task.args)

      if (exitCode !== 0) {
        throw new Error(`FFmpeg 退出码: ${exitCode}\n最近日志:\n${lastLogs.slice(-8).join('\n')}`)
      }
    } catch (e: any) {
      if (cancelRequested) {
        cancelRequested = false
        throw new Error(FFMPEG_CANCELLED_MESSAGE)
      }
      for (const input of task.inputFiles) {
        try { await ffmpeg.deleteFile(input.name) } catch {}
      }

      const errMsg = e?.message || String(e)
      const cmdStr = task.args.join(' ')

      // 分类错误，给出针对性建议
      let userMessage = ''
      if (errMsg.includes('memory access out of bounds') || errMsg.includes('RuntimeError')) {
        userMessage =
          `处理失败：内存访问越界（memory access out of bounds）\n\n` +
          `这是 ffmpeg.wasm 内核的缺陷，不是参数或画质设置问题：\n` +
          `@ffmpeg/core 0.12.x 里的 libvpx-vp9 / libopus 编码器会越界访问 wasm 内存。\n` +
          `WebM / OGG 相关工具已改用浏览器原生 WebCodecs 编码，正常不会再触发此错误。\n\n` +
          `建议：\n` +
          `• 如需输出 WebM / OGG，请使用「MP4 转 WebM」「音频转 OGG」工具\n` +
          `• 其他工具遇到此错误，可先用「无损转封装」把文件转成标准 MP4 再处理\n` +
          `• 换用最新版 Chrome / Edge 可让更多工具走原生 WebCodecs 管线\n\n` +
          `技术详情：${errMsg.slice(0, 200)}\n` +
          `执行命令：${cmdStr.slice(0, 200)}`
      } else if (errMsg.includes('Invalid data found') || errMsg.includes('Invalid argument')) {
        userMessage =
          `处理失败：无法识别文件格式或参数无效\n\n` +
          `可能原因：文件损坏、格式不支持、或参数组合有误\n` +
          `建议：先用「视频格式转换」转为标准 MP4 后再处理\n\n` +
          `技术详情：${errMsg.slice(0, 200)}`
      } else if (errMsg.includes('Permission denied') || errMsg.includes('Operation not permitted')) {
        userMessage =
          `处理失败：文件访问权限问题\n\n` +
          `建议：刷新页面后重试，或重新上传文件\n\n` +
          `技术详情：${errMsg.slice(0, 200)}`
      } else {
        userMessage =
          `处理失败：${errMsg.slice(0, 300)}\n\n` +
          `提示：某些视频格式/编码可能不被支持，请尝试先用「无损转封装」或「视频格式转换」转为 MP4 后再处理。\n` +
          `执行命令：${cmdStr.slice(0, 200)}`
      }

      throw new Error(userMessage)
    }

    let data
    try {
      data = await ffmpeg.readFile(task.outputName)
    } catch (e: any) {
      throw new Error(`读取输出文件失败: ${e?.message || e}`)
    }

    const blob = new Blob([new Uint8Array(data as Uint8Array)], { type: getMimeType(task.outputName) })

    for (const input of task.inputFiles) {
      try { await ffmpeg.deleteFile(input.name) } catch {}
    }
    try { await ffmpeg.deleteFile(task.outputName) } catch {}

    return blob
  } finally {
    ffmpeg.off('log', onLog)
    if (task.onProgress) ffmpeg.off('progress', onProgress)
  }
}

function getMimeType(filename: string): string {
  const ext = filename.split('.').pop()?.toLowerCase()
  const map: Record<string, string> = {
    mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
    mkv: 'video/x-matroska', avi: 'video/x-msvideo',
    mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac',
    ogg: 'audio/ogg', flac: 'audio/flac', m4a: 'audio/mp4',
    gif: 'image/gif', png: 'image/png', jpg: 'image/jpeg',
    jpeg: 'image/jpeg', webp: 'image/webp',
    srt: 'text/plain', vtt: 'text/vtt', txt: 'text/plain',
  }
  return map[ext || ''] || 'application/octet-stream'
}

export function checkSharedArrayBuffer(): boolean {
  return (
    typeof SharedArrayBuffer !== 'undefined' &&
    (typeof globalThis.crossOriginIsolated !== 'boolean' || globalThis.crossOriginIsolated)
  )
}

export interface InputProbe {
  width: number
  height: number
  hasAudio: boolean
}

/**
 * 探测单个输入的分辨率与是否含音轨。
 *
 * 为什么需要：拼接类工具要改用 filter_complex 的 concat 滤镜，而 concat 滤镜
 * 要求每一段的流数量一致——只要有一个输入没有音轨，[i:a] 就会直接报错；
 * 同时 concat 前必须把各段 scale/pad 到同一画布，所以得先知道尺寸。
 * 这里让 ffmpeg 只做输入分析（不带输出，退出码必然是 1），从 stderr 日志里取信息，
 * 不产生任何产物、不解码画面，开销极小。
 */
export async function probeInput(file: File | Blob, name: string): Promise<InputProbe> {
  const result: InputProbe = { width: 0, height: 0, hasAudio: false }
  const ffmpeg = await getFFmpeg()
  const logs: string[] = []
  const onLog = ({ message }: { message: string }) => logs.push(message)

  try {
    await ffmpeg.writeFile(name, await fetchFile(file))
  } catch {
    return result
  }

  ffmpeg.on('log', onLog)
  try {
    await ffmpeg.exec(['-i', name])
  } catch {
    // 无输出文件，退出码非 0 属预期
  } finally {
    ffmpeg.off('log', onLog)
    try { await ffmpeg.deleteFile(name) } catch {}
  }

  for (const line of logs) {
    if (/Stream #\d+:\d+.*: Audio:/.test(line)) result.hasAudio = true
    if (!result.width) {
      const m = line.match(/Stream #\d+:\d+.*: Video:.*?(\d{2,5})x(\d{2,5})[\s,[]/)
      if (m) { result.width = parseInt(m[1]); result.height = parseInt(m[2]) }
    }
  }
  return result
}

export function resetFFmpeg() {
  cancelRequested = false
  try {
    ffmpegInstance?.terminate()
  } catch {
    /* ignore */
  }
  ffmpegInstance = null
  loadPromise = null
  loadFailed = false
}