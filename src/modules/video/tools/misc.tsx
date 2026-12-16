/**
 * 其他特殊工具
 * 包含：预览图提取、添加背景音乐
 */
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { CheckCircle2, Download, LayoutGrid } from 'lucide-react'
import { blobToTransferFile, useWorkbenchTransfer } from '../../../shared/workbenchTransfer'
import ToolShell from '../components/ToolShell'
import FileUpload from '../components/FileUpload'
import { useToolProcessor } from '../components/useToolProcessor'
import { getToolById } from '../data/tools'
import { useI18n } from '../i18n'
import { cancelCurrentFFmpeg, isCancelledError, runFFmpegTask } from '../lib/ffmpegEngine'
import { makeIoNames } from '../lib/fileUrl'
import { downloadBlob } from '../lib/utils'
import ProgressBar from '../components/ProgressBar'

interface FrameItem {
  blob: Blob
  name: string
  url: string
}

/* ========== 视频预览图提取 ========== */
export function ThumbnailExtract() {
  const navigate = useNavigate()
  const sendToCollage = useWorkbenchTransfer((s) => s.sendToCollage)
  const sendManyToCollage = useWorkbenchTransfer((s) => s.sendManyToCollage)
  const tool = getToolById('thumbnail-extract')!
  const { t } = useI18n()
  const [file, setFile] = useState<File | null>(null)
  const [count, setCount] = useState('6')
  const [format, setFormat] = useState('jpg')
  const [processing, setProcessing] = useState(false)
  const [results, setResults] = useState<FrameItem[]>([])
  const [progress, setProgress] = useState(0)
  const resultsRef = useRef<FrameItem[]>([])
  const cancelledRef = useRef(false)

  const clearResults = () => {
    resultsRef.current.forEach((item) => URL.revokeObjectURL(item.url))
    resultsRef.current = []
    setResults([])
  }

  useEffect(() => {
    return () => {
      resultsRef.current.forEach((item) => URL.revokeObjectURL(item.url))
      resultsRef.current = []
    }
  }, [])

  const handleCancel = () => {
    cancelledRef.current = true
    cancelCurrentFFmpeg()
    setProcessing(false)
    setProgress(0)
  }

  const handleStart = async () => {
    if (!file) return
    cancelledRef.current = false
    setProcessing(true)
    clearResults()
    setProgress(0)
    const { inputName } = makeIoNames(file.name, format)
    const n = parseInt(count, 10)

    for (let i = 0; i < n; i++) {
      if (cancelledRef.current) break
      setProgress((i + 1) / n)
      const outputName = `frame_${i + 1}.${format}`
      const timestamp = `${(i / n) * 100}%`
      try {
        const blob = await runFFmpegTask({
          inputFiles: [{ name: inputName, file }],
          args: ['-i', inputName, '-vf', `select='eq(n,${i * 30})'`, '-vsync', 'vfr', '-frames:v', '1', outputName],
          outputName,
        })
        if (cancelledRef.current) break
        const item = { blob, name: outputName, url: URL.createObjectURL(blob) }
        resultsRef.current = [...resultsRef.current, item]
        setResults(resultsRef.current)
      } catch (e: unknown) {
        if (cancelledRef.current || isCancelledError(e)) break
        try {
          const blob = await runFFmpegTask({
            inputFiles: [{ name: inputName, file }],
            args: ['-i', inputName, '-ss', timestamp, '-frames:v', '1', outputName],
            outputName,
          })
          if (cancelledRef.current) break
          const item = { blob, name: outputName, url: URL.createObjectURL(blob) }
          resultsRef.current = [...resultsRef.current, item]
          setResults(resultsRef.current)
        } catch (err: unknown) {
          if (cancelledRef.current || isCancelledError(err)) break
        }
      }
    }
    setProcessing(false)
  }

  return (
    <ToolShell tool={tool} maxWidth="max-w-3xl">
      {results.length > 0 && !processing && (
        <div className="animate-slide-up">
          <div className="text-center mb-4">
            <CheckCircle2 size={32} style={{ margin: '0 auto 8px', color: 'var(--ks-success)' }} />
            <h3 className="text-lg font-bold">提取了 {results.length} 帧</h3>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-5">
            {results.map((r, i) => (
              <div key={i} className="relative group">
                <img src={r.url} alt={r.name} className="w-full rounded-xl object-cover aspect-video bg-gray-100" />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-xl flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => downloadBlob(r.blob, r.name)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-gray-900"
                  >
                    <Download size={12} /> 下载
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      sendToCollage(blobToTransferFile(r.blob, r.name))
                      navigate('/collage')
                    }}
                    className="inline-flex items-center gap-1 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-gray-900"
                  >
                    <LayoutGrid size={12} /> 拼图
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 justify-center">
            <button
              type="button"
              onClick={() => results.forEach((r, i) => setTimeout(() => downloadBlob(r.blob, r.name), i * 150))}
              className="btn-primary"
            >
              <Download size={15} /> {t('downloadAll')}
            </button>
            <button
              type="button"
              onClick={() => {
                sendManyToCollage(results.slice(0, 16).map((r) => blobToTransferFile(r.blob, r.name)))
                navigate('/collage')
              }}
              className="btn-secondary"
            >
              <LayoutGrid size={15} /> {results.length > 16 ? '前 16 帧发到拼图' : '全部发到拼图'}
            </button>
            <button
              type="button"
              onClick={() => {
                clearResults()
                setFile(null)
              }}
              className="btn-secondary"
            >
              {t('reset')}
            </button>
          </div>
        </div>
      )}
      {!(results.length > 0 && !processing) && (
        <>
          <FileUpload
            accept="video/*"
            selectedFiles={file ? [file] : []}
            onFilesSelected={(f) => {
              setFile(f[0])
              clearResults()
            }}
            onRemove={() => setFile(null)}
          />
          {file && (
            <div className="mt-5 space-y-4 animate-slide-up">
              <div>
                <label className="label">抽取帧数</label>
                <select className="select" value={count} onChange={(e) => setCount(e.target.value)}>
                  <option value="3">3 帧</option>
                  <option value="6">6 帧</option>
                  <option value="9">9 帧</option>
                  <option value="12">12 帧</option>
                  <option value="20">20 帧</option>
                </select>
              </div>
              <div>
                <label className="label">输出格式</label>
                <select className="select" value={format} onChange={(e) => setFormat(e.target.value)}>
                  <option value="jpg">JPEG</option>
                  <option value="png">PNG (无损)</option>
                  <option value="webp">WebP</option>
                </select>
              </div>
              {processing && (
                <div className="space-y-2.5">
                  <ProgressBar progress={progress} label="抽取帧中…" />
                  <div className="flex justify-end">
                    <button type="button" onClick={handleCancel} className="btn-secondary text-xs">
                      取消提取
                    </button>
                  </div>
                </div>
              )}
              <div className="flex gap-3">
                <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
                  {t('start')}
                </button>
                <button type="button" onClick={() => setFile(null)} className="btn-secondary">
                  {t('reset')}
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </ToolShell>
  )
}

/* ========== 添加背景音乐 ========== */
export function AddBgm() {
  const tool = getToolById('add-bgm')!
  const { t } = useI18n()
  const [videoFile, setVideoFile] = useState<File | null>(null)
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [mode, setMode] = useState<'replace' | 'mix'>('replace')
  const [volume, setVolume] = useState('100')
  const [loop, setLoop] = useState(true)
  const { processing, process, reset, ResultView, ProgressView, ErrorView } = useToolProcessor()

  const handleStart = () => {
    if (!videoFile || !audioFile) return
    const vName = `video_${Date.now()}.${videoFile.name.split('.').pop()}`
    const aName = `audio_${Date.now()}.${audioFile.name.split('.').pop()}`
    const vol = parseInt(volume, 10) / 100

    process({
      outputExt: 'mp4',
      inputFiles: [
        { name: vName, file: videoFile },
        { name: aName, file: audioFile },
      ],
      buildArgs: (inp, out) => {
        if (mode === 'replace') {
          return [
            '-i',
            inp[0],
            loop ? '-stream_loop' : '',
            loop ? '-1' : '',
            '-i',
            inp[1],
            '-c:v',
            'copy',
            '-c:a',
            'aac',
            '-b:a',
            '192k',
            '-filter_complex',
            `[1:a]volume=${vol}[a]`,
            '-map',
            '0:v',
            '-map',
            '[a]',
            '-shortest',
            '-movflags',
            '+faststart',
            out,
          ].filter(Boolean)
        }
        return [
          '-i',
          inp[0],
          '-i',
          inp[1],
          '-filter_complex',
          `[1:a]volume=${vol}[bgm];[0:a][bgm]amix=inputs=2:duration=first[a]`,
          '-map',
          '0:v',
          '-map',
          '[a]',
          '-c:v',
          'copy',
          '-c:a',
          'aac',
          '-b:a',
          '192k',
          '-shortest',
          '-movflags',
          '+faststart',
          out,
        ]
      },
    })
  }

  return (
    <ToolShell tool={tool} maxWidth="max-w-3xl">
      <ResultView
        onReset={() => {
          setVideoFile(null)
          setAudioFile(null)
        }}
      />
      <div className="space-y-4">
        <div>
          <label className="label">视频文件</label>
          <FileUpload
            accept="video/*"
            selectedFiles={videoFile ? [videoFile] : []}
            onFilesSelected={(f) => {
              setVideoFile(f[0])
              reset()
            }}
            onRemove={() => setVideoFile(null)}
          />
        </div>
        <div>
          <label className="label">背景音乐文件</label>
          <FileUpload
            accept="audio/*"
            selectedFiles={audioFile ? [audioFile] : []}
            onFilesSelected={(f) => setAudioFile(f[0])}
            onRemove={() => setAudioFile(null)}
          />
        </div>
      </div>
      {videoFile && audioFile && (
        <div className="mt-5 space-y-4 animate-slide-up">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setMode('replace')}
              className="flex-1 py-2.5 rounded-full text-sm font-medium transition-colors"
              style={{
                background: mode === 'replace' ? 'var(--ks-accent)' : 'var(--ks-bg-subtle)',
                color: mode === 'replace' ? '#ffffff' : 'var(--ks-text)',
              }}
            >
              替换原声
            </button>
            <button
              type="button"
              onClick={() => setMode('mix')}
              className="flex-1 py-2.5 rounded-full text-sm font-medium transition-colors"
              style={{
                background: mode === 'mix' ? 'var(--ks-accent)' : 'var(--ks-bg-subtle)',
                color: mode === 'mix' ? '#ffffff' : 'var(--ks-text)',
              }}
            >
              混合原声
            </button>
          </div>
          <div>
            <label className="label">背景音乐音量: {volume}%</label>
            <input type="range" min={10} max={200} value={volume} onChange={(e) => setVolume(e.target.value)} />
          </div>
          {mode === 'replace' && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={loop}
                onChange={(e) => setLoop(e.target.checked)}
                className="w-4 h-4 rounded"
              />
              <span className="text-sm">循环播放（音乐短于视频时）</span>
            </label>
          )}
          <div className="flex gap-3">
            <button type="button" onClick={handleStart} disabled={processing} className="btn-primary flex-1">
              {t('start')}
            </button>
            <button
              type="button"
              onClick={() => {
                setVideoFile(null)
                setAudioFile(null)
                reset()
              }}
              className="btn-secondary"
            >
              {t('reset')}
            </button>
          </div>
        </div>
      )}
      <ProgressView />
      <ErrorView />
    </ToolShell>
  )
}
