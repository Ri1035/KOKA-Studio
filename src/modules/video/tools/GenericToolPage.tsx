import { useRef, useState } from 'react'
import { useParams, Link } from 'react-router'
import { ArrowLeft, CheckCircle2, Download } from 'lucide-react'
import { getToolById } from '../data/tools'
import { useI18n } from '../i18n'
import FileUpload from '../components/FileUpload'
import ProgressBar from '../components/ProgressBar'
import { ToolIcon } from '../components/ToolIcon'
import { ImageHandoffButtons } from '../components/ImageHandoffButtons'
import { cancelCurrentFFmpeg, isCancelledError, runFFmpegTask } from '../lib/ffmpegEngine'
import { makeIoNames } from '../lib/fileUrl'
import { generateFFmpegArgs, QUALITY_OPTIONS } from '../lib/ffmpegCommands'
import { transcodeWithFallback, type NativeContainer } from '../lib/webcodecs'
import { replaceExtension, downloadBlob, formatFileSize } from '../lib/utils'

export default function GenericToolPage() {
  const { id } = useParams<{ id: string }>()
  const tool = getToolById(id || '')
  const { t } = useI18n()

  const [file, setFile] = useState<File | null>(null)
  const [params, setParams] = useState<Record<string, string>>({})
  const [quality, setQuality] = useState('192k')
  const [processing, setProcessing] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<{ blob: Blob; name: string } | null>(null)
  const [error, setError] = useState('')
  const [engineLoading, setEngineLoading] = useState(false)
  const cancelledRef = useRef(false)

  if (!tool) {
    return (
      <div className="text-center py-16">
        <p style={{ color: 'var(--ks-text-secondary)' }}>工具不存在</p>
        <Link to="/video" className="btn-primary mt-4 inline-flex">
          {t('back')}
        </Link>
      </div>
    )
  }

  const config = tool.genericConfig

  const handleCancel = () => {
    cancelledRef.current = true
    cancelCurrentFFmpeg()
    setProcessing(false)
    setEngineLoading(false)
    setProgress(0)
    setError('已取消处理')
  }

  const handleStart = async () => {
    if (!file || !config) return
    cancelledRef.current = false
    setProcessing(true)
    setEngineLoading(true)
    setProgress(0)
    setError('')
    setResult(null)

    const { inputName, outputName } = makeIoNames(file.name, config.outputExt)

    try {
      const allParams = { ...params }
      if (config.showQuality) allParams.quality = quality

      const args = generateFFmpegArgs(config.command, inputName, outputName, allParams)

      const container: NativeContainer | null =
        config.command === 'to-webm' ? 'webm' : config.command === 'to-ogg' ? 'ogg' : null

      const ffmpegRun = () =>
        runFFmpegTask({
          inputFiles: [{ name: inputName, file }],
          args,
          outputName,
          onProgress: (p) => {
            setEngineLoading(false)
            setProgress(p.progress)
          },
        })

      const blob = container
        ? await transcodeWithFallback({
            file,
            container,
            onProgress: (p) => {
              setEngineLoading(false)
              setProgress(p)
            },
            ffmpegFallback: ffmpegRun,
          })
        : await ffmpegRun()

      setResult({ blob, name: replaceExtension(file.name, config.outputExt) })
    } catch (e: unknown) {
      if (cancelledRef.current || isCancelledError(e)) {
        setError('已取消处理')
      } else {
        setError(e instanceof Error ? e.message : '处理失败，请重试')
      }
    } finally {
      setProcessing(false)
      setEngineLoading(false)
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-5 py-7 animate-fade-in w-full">
      <div className="mb-5">
        <Link
          to="/video"
          className="inline-flex items-center gap-1.5 text-sm font-medium transition-colors"
          style={{ color: 'var(--ks-text-secondary)' }}
        >
          <ArrowLeft size={15} />
          {t('back')}
        </Link>
        <div className="flex items-center gap-3.5 mt-3">
          <ToolIcon toolId={tool.id} category={tool.category} size={20} boxSize={44} />
          <div>
            <h1 className="text-xl font-bold" style={{ color: 'var(--ks-text)', margin: 0 }}>
              {tool.name}
            </h1>
            <p className="text-sm" style={{ color: 'var(--ks-text-secondary)', margin: '2px 0 0' }}>
              {tool.description}
            </p>
          </div>
        </div>
      </div>

      <div className="card p-6">
        {!result ? (
          <>
            <FileUpload
              accept={config?.accept || '*'}
              selectedFiles={file ? [file] : []}
              onFilesSelected={(files) => {
                setFile(files[0])
                setResult(null)
              }}
              onRemove={() => setFile(null)}
            />

            {file && config?.params && config.params.length > 0 && (
              <div className="mt-5 space-y-4 animate-slide-up">
                {config.params.map((p) => (
                  <div key={p.key}>
                    <label className="label">{p.label}</label>
                    {p.type === 'select' && (
                      <select
                        className="select"
                        value={params[p.key] || String(p.default)}
                        onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                      >
                        {p.options?.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {p.type === 'slider' && (
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min={p.min}
                          max={p.max}
                          step={p.step}
                          value={params[p.key] || String(p.default)}
                          onChange={(e) => setParams((prev) => ({ ...prev, [p.key]: e.target.value }))}
                        />
                        <span className="text-sm font-medium w-16 text-right" style={{ color: 'var(--ks-text-secondary)' }}>
                          {params[p.key] || p.default}
                          {p.unit}
                        </span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {file && config?.showQuality && (
              <div className="mt-5 animate-slide-up">
                <label className="label">{t('quality')}</label>
                <select className="select" value={quality} onChange={(e) => setQuality(e.target.value)}>
                  {QUALITY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {processing && (
              <div className="mt-5 animate-slide-up space-y-2.5">
                <ProgressBar progress={progress} label={engineLoading ? t('loadingEngine') : t('processing')} indeterminate={engineLoading} />
                <div className="flex justify-end">
                  <button type="button" onClick={handleCancel} className="btn-secondary text-xs">
                    取消处理
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="mt-4 p-3.5 rounded-xl text-sm whitespace-pre-wrap" style={{ background: 'var(--ks-danger-soft)', color: 'var(--ks-danger)' }}>
                {error}
              </div>
            )}

            <div className="mt-6 flex gap-3">
              <button type="button" onClick={handleStart} disabled={!file || processing} className="btn-primary flex-1">
                {processing ? t('processing') : t('start')}
              </button>
              {file && !processing && (
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    setResult(null)
                  }}
                  className="btn-secondary"
                >
                  {t('reset')}
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="text-center py-6 animate-slide-up">
            <div
              style={{
                width: 52,
                height: 52,
                borderRadius: '50%',
                background: 'var(--ks-success-soft)',
                color: 'var(--ks-success)',
                margin: '0 auto 14px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CheckCircle2 size={28} />
            </div>
            <h3 className="text-lg font-bold mb-1">{t('done')}</h3>
            <p className="text-sm mb-1" style={{ color: 'var(--ks-text-secondary)' }}>
              {result.name}
            </p>
            <p className="text-xs mb-6" style={{ color: 'var(--ks-text-tertiary)' }}>
              {formatFileSize(result.blob.size)}
            </p>
            <div className="flex gap-3 justify-center">
              <button type="button" onClick={() => downloadBlob(result.blob, result.name)} className="btn-primary">
                <Download size={15} /> {t('download')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setResult(null)
                  setFile(null)
                  setProgress(0)
                }}
                className="btn-secondary"
              >
                {t('reset')}
              </button>
            </div>
            <ImageHandoffButtons blob={result.blob} name={result.name} />
          </div>
        )}
      </div>
    </div>
  )
}
