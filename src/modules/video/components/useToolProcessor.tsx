import { useState, useRef } from 'react'
import { CheckCircle2, Download } from 'lucide-react'
import ProgressBar from './ProgressBar'
import { ImageHandoffButtons } from './ImageHandoffButtons'
import { cancelCurrentFFmpeg, isCancelledError, runFFmpegTask } from '../lib/ffmpegEngine'
import { transcodeWithFallback, type NativeContainer } from '../lib/webcodecs'
import { downloadBlob, replaceExtension, formatFileSize } from '../lib/utils'
import { useI18n } from '../i18n'
import { addHistory, updateHistory } from '../lib/history'
import { addErrorLog } from '../lib/errorLog'

interface ResultState {
  blob: Blob
  name: string
}

interface UseToolProcessorOptions {
  outputExt: string
  buildArgs: (inputNames: string[], outputName: string, params: Record<string, string>) => string[]
  inputFiles: { name: string; file: File | Blob }[]
  native?: NativeContainer
  onSuccess?: (result: ResultState) => void
  toolId?: string
  toolName?: string
}

export function useToolProcessor() {
  const { t } = useI18n()
  const [processing, setProcessing] = useState(false)
  const [engineLoading, setEngineLoading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [result, setResult] = useState<ResultState | null>(null)
  const historyIdRef = useRef<string | null>(null)
  const startTimeRef = useRef<number>(0)
  const cancelledRef = useRef(false)

  const cancel = () => {
    cancelledRef.current = true
    cancelCurrentFFmpeg()
    setProcessing(false)
    setEngineLoading(false)
    setProgress(0)
    setError('已取消处理')
    if (historyIdRef.current) {
      updateHistory(historyIdRef.current, {
        status: 'failed',
        errorMessage: '用户取消处理',
        duration: Date.now() - startTimeRef.current,
      })
    }
  }

  const process = async (opts: UseToolProcessorOptions) => {
    cancelledRef.current = false
    setProcessing(true)
    setEngineLoading(true)
    setProgress(0)
    setError('')
    setResult(null)
    startTimeRef.current = Date.now()

    const firstFile = opts.inputFiles[0]?.file
    const inputFileName = firstFile instanceof File ? firstFile.name : 'input'
    const inputFileSize = firstFile instanceof File ? firstFile.size : 0

    const record = addHistory({
      toolId: opts.toolId || 'unknown',
      toolName: opts.toolName || '媒体处理',
      inputFileName,
      inputFileSize,
      outputExt: opts.outputExt,
      status: 'processing',
    })
    historyIdRef.current = record.id

    const outputName = `output_${Date.now()}.${opts.outputExt}`

    try {
      const args = opts.buildArgs(
        opts.inputFiles.map((f) => f.name),
        outputName,
        {},
      )

      const ffmpegRun = () =>
        runFFmpegTask({
          inputFiles: opts.inputFiles,
          args,
          outputName,
          onProgress: (p) => {
            setEngineLoading(false)
            setProgress(p.progress)
          },
        })

      const blob =
        opts.native && firstFile
          ? await transcodeWithFallback({
              file: firstFile,
              container: opts.native,
              onProgress: (p) => {
                setEngineLoading(false)
                setProgress(p)
              },
              ffmpegFallback: ffmpegRun,
            })
          : await ffmpegRun()

      const firstName = opts.inputFiles[0]?.name || 'output'
      const resultName = replaceExtension(firstName.replace(/^input_\d+/, ''), opts.outputExt)
      const r = { blob, name: resultName }
      setResult(r)

      updateHistory(record.id, {
        status: 'success',
        outputFileName: resultName,
        outputFileSize: blob.size,
        duration: Date.now() - startTimeRef.current,
      })

      opts.onSuccess?.(r)
    } catch (e: unknown) {
      if (cancelledRef.current || isCancelledError(e)) {
        setError('已取消处理')
        updateHistory(record.id, {
          status: 'failed',
          errorMessage: '用户取消处理',
          duration: Date.now() - startTimeRef.current,
        })
        return
      }
      const errMsg = e instanceof Error ? e.message : String(e || '处理失败，请重试')
      setError(errMsg)

      updateHistory(record.id, {
        status: 'failed',
        errorMessage: errMsg,
        duration: Date.now() - startTimeRef.current,
      })

      addErrorLog({
        type: 'ffmpeg',
        message: errMsg,
        stack: e instanceof Error ? e.stack : undefined,
        toolId: opts.toolId,
      })
    } finally {
      setProcessing(false)
      setEngineLoading(false)
    }
  }

  const reset = () => {
    setResult(null)
    setProgress(0)
    setError('')
  }

  const ResultView = ({ onReset }: { onReset?: () => void }) => {
    if (!result) return null
    return (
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
        <h3 className="text-lg font-bold mb-1" style={{ color: 'var(--ks-text)' }}>
          {t('done')}
        </h3>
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
              reset()
              onReset?.()
            }}
            className="btn-secondary"
          >
            {t('reset')}
          </button>
        </div>
        <ImageHandoffButtons blob={result.blob} name={result.name} />
      </div>
    )
  }

  const ProgressView = () => {
    if (!processing) return null
    return (
      <div className="mt-5 animate-slide-up space-y-2.5">
        <ProgressBar
          progress={progress}
          label={engineLoading ? t('loadingEngine') : t('processing')}
          indeterminate={engineLoading}
          showPercent={!engineLoading}
        />
        <div className="flex justify-end">
          <button type="button" onClick={cancel} className="btn-secondary text-xs">
            取消处理
          </button>
        </div>
      </div>
    )
  }

  const ErrorView = () => {
    if (!error) return null
    return (
      <div
        className="mt-4 p-3.5 rounded-xl text-sm whitespace-pre-wrap"
        style={{ background: 'var(--ks-danger-soft)', color: 'var(--ks-danger)' }}
      >
        {error}
      </div>
    )
  }

  return { processing, progress, error, result, process, cancel, reset, ResultView, ProgressView, ErrorView }
}
