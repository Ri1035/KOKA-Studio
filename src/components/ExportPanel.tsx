import { Download, Loader2 } from 'lucide-react'
import { Field, NumberInput, Segmented, Slider } from './ui/Controls'
import { useI18n } from '../i18n'
import type { CollageStore } from '../hooks/useCollage'
import {
  EXPORT_WIDTH_PRESETS,
  FORMAT_LABEL,
  MAX_EXPORT_WIDTH,
  MIN_EXPORT_WIDTH,
} from '../lib/export'
import type { ExportFormat } from '../types'
import { computeExportSize } from '../lib/render'
import { formatBytes } from '../lib/image'

interface Props {
  store: CollageStore
  busy: boolean
  lastResult: { size: number; width: number; height: number } | null
  onExport: () => void
}

export function ExportPanel({ store, busy, lastResult, onExport }: Props) {
  const { t } = useI18n()
  const { exportOptions, setExportOptions, setStyle, scene, style, filledCount } = store

  // 输出尺寸唯一事实源：自定义比例 → 输出 = 画布尺寸精确值；其它 → 导出宽度 + 比例推导
  const size = computeExportSize(scene, exportOptions)
  const isPreset = EXPORT_WIDTH_PRESETS.includes(exportOptions.width)
  // 自定义画布比例下「输出 = 画布尺寸」，导出宽度档位改为等比缩放画布尺寸，保证联动
  const isCustomRatio = !scene.originalGrid && style.ratio === 'custom'

  const applyExportWidth = (width: number) => {
    setExportOptions({ width })
    if (isCustomRatio) {
      const ratio = (style.customWidth || 1600) / (style.customHeight || 900)
      setStyle({ customWidth: width, customHeight: Math.max(100, Math.round(width / ratio)) })
    }
  }

  return (
    <>
      <Field label={t('exportFormat')}>
        <Segmented<ExportFormat>
          value={exportOptions.format}
          onChange={(format) => setExportOptions({ format })}
          options={[
            { value: 'png', label: FORMAT_LABEL.png },
            { value: 'jpeg', label: FORMAT_LABEL.jpeg },
            { value: 'webp', label: FORMAT_LABEL.webp },
          ]}
        />
      </Field>

      <Field
        label={t('exportQuality')}
        value={exportOptions.format === 'png' ? t('lossless') : `${Math.round(exportOptions.quality * 100)}%`}
      >
        <Slider
          value={Math.round(exportOptions.quality * 100)}
          min={50}
          max={100}
          disabled={exportOptions.format === 'png'}
          onChange={(v) => setExportOptions({ quality: v / 100 })}
        />
        {exportOptions.format === 'png' && <div className="field-hint">{t('pngLosslessHint')}</div>}
      </Field>

      <div className="divider" />

      <Field label={t('exportWidth')} value={`${exportOptions.width}px`}>
        <div className="ratio-row">
          {EXPORT_WIDTH_PRESETS.map((w) => (
            <button
              key={w}
              type="button"
              className={`ratio-btn${exportOptions.width === w ? ' is-active' : ''}`}
              onClick={() => applyExportWidth(w)}
            >
              {w}
            </button>
          ))}
          <button
            type="button"
            className={`ratio-btn${!isPreset ? ' is-active' : ''}`}
            onClick={() => applyExportWidth(1440)}
          >
            {t('widthCustom')}
          </button>
        </div>
        <div style={{ marginTop: 8 }}>
          <NumberInput
            value={exportOptions.width}
            min={MIN_EXPORT_WIDTH}
            max={MAX_EXPORT_WIDTH}
            onChange={applyExportWidth}
          />
        </div>
        <div className="field-hint" style={{ marginTop: 8 }}>
          {isCustomRatio ? t('exportWidthCustomHint') : t('exportHint')}
        </div>
      </Field>

      <Field label={t('outputSize')} value={`${size.width} × ${size.height} px`}>
        <div className="field-hint">
          {lastResult
            ? `${t('lastExport')}：${formatBytes(lastResult.size)}`
            : isCustomRatio
              ? t('outputSizeCustomHint')
              : t('exportSizeHint')}
        </div>
      </Field>

      <button
        type="button"
        className="btn btn-primary btn-lg"
        disabled={busy || filledCount === 0}
        onClick={onExport}
      >
        {busy ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
        {busy ? t('downloading') : t('download')}
      </button>
    </>
  )
}
