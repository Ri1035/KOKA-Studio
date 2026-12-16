import type { CSSProperties } from 'react'
import type { GridLayout } from '../types'
import { COUNT_OPTIONS, getAreaNames, toGridTemplateAreas } from '../lib/layouts'
import { toCssGrid } from '../lib/geometry'
import { useI18n } from '../i18n'
import type { CollageStore } from '../hooks/useCollage'

/** 布局缩略图：直接用 CSS Grid 渲染，与真实渲染共用同一份布局数据 */
function LayoutThumb({ layout, active }: { layout: GridLayout; active: boolean }) {
  const css = toCssGrid(layout)
  const names = getAreaNames(layout)
  const style: CSSProperties = {
    gridTemplateColumns: css.gridTemplateColumns,
    gridTemplateRows: css.gridTemplateRows,
    gridTemplateAreas: toGridTemplateAreas(layout),
  }
  return (
    <div className="layout-thumb" style={style}>
      {names.map((name) => (
        <div key={name} className="layout-cell" style={{ gridArea: name, opacity: active ? 1 : 0.9 }} />
      ))}
    </div>
  )
}

/** 原图比例拼图迷你预览：rows × cols 网格，前 count 格填充 */
function OrigGridThumb({ rows, cols, count }: { rows: number; cols: number; count: number }) {
  return (
    <div
      className="orig-grid-thumb"
      style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}
    >
      {Array.from({ length: rows * cols }, (_, i) => (
        <div key={i} className={i < count ? 'is-filled' : ''} />
      ))}
    </div>
  )
}

/** 小步进器：标签 − 值 + */
function Stepper({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  onChange: (next: number) => void
}) {
  return (
    <div className="orig-stepper">
      <span className="field-label">{label}</span>
      <div className="orig-stepper-ctrl">
        <button
          type="button"
          className="ratio-btn"
          aria-label={`${label} -1`}
          disabled={value <= min}
          onClick={() => onChange(value - 1)}
        >
          −
        </button>
        <span className="orig-stepper-value">{value}</span>
        <button
          type="button"
          className="ratio-btn"
          aria-label={`${label} +1`}
          disabled={value >= max}
          onClick={() => onChange(value + 1)}
        >
          +
        </button>
      </div>
    </div>
  )
}

export function LayoutPanel({ store }: { store: CollageStore }) {
  const { t } = useI18n()
  const { count, setCount, layouts, layout, setLayoutIndex, layoutIndex, origGrid, setOrigGrid, photos } = store
  const origMode = origGrid.enabled

  // 模板调换：在当前图片数量下按顺序轮换布局模板
  const total = layouts.length
  const step = (delta: number) => {
    if (total <= 1) return
    setLayoutIndex((layoutIndex + delta + total) % total)
  }
  const shuffle = () => {
    if (total <= 1) return
    let next = layoutIndex
    while (next === layoutIndex) next = Math.floor(Math.random() * total)
    setLayoutIndex(next)
  }

  return (
    <>
      {/* 图片数量选择器只服务模板布局的槽位数；原图模式以导入图片数为准 */}
      {!origMode && (
        <section>
          <div className="section-title">{t('imageCount')}</div>
          <div className="count-grid">
            {COUNT_OPTIONS.map((n) => (
              <button
                key={n}
                type="button"
                className={`count-cell${n === count ? ' is-active' : ''}`}
                onClick={() => setCount(n)}
                aria-pressed={n === count}
              >
                {n}
              </button>
            ))}
          </div>
          <div className="field-hint" style={{ marginTop: 8 }}>
            {t('imageCountHint')}
          </div>
        </section>
      )}

      <section>
        <div className="section-title">{t('layoutMode')}</div>
        <div className="ratio-row">
          <button
            type="button"
            className={`ratio-btn${!origMode ? ' is-active' : ''}`}
            onClick={() => setOrigGrid({ enabled: false })}
            aria-pressed={!origMode}
          >
            {t('layoutModeTemplate')}
          </button>
          <button
            type="button"
            className={`ratio-btn${origMode ? ' is-active' : ''}`}
            onClick={() => setOrigGrid({ enabled: true })}
            aria-pressed={origMode}
          >
            {t('layoutModeOriginal')}
          </button>
        </div>
      </section>

      {origMode ? (
        <section>
          <div className="section-title">{t('origGridTitle')}</div>
          <div className="orig-grid-row">
            <Stepper
              label={t('origRows')}
              value={origGrid.rows}
              min={1}
              max={16}
              onChange={(rows) => setOrigGrid({ rows })}
            />
            <span className="orig-grid-x">×</span>
            <Stepper
              label={t('origCols')}
              value={origGrid.cols}
              min={1}
              max={16}
              onChange={(cols) => setOrigGrid({ cols })}
            />
            <OrigGridThumb rows={origGrid.rows} cols={origGrid.cols} count={Math.min(photos.length, origGrid.rows * origGrid.cols)} />
          </div>
          <div className="field-hint" style={{ marginTop: 8 }}>
            {t('origGridHint')}
          </div>
          {photos.length > origGrid.rows * origGrid.cols && (
            <div className="field-hint" style={{ marginTop: 4 }}>
              {t('origGridOverflow', photos.length - origGrid.rows * origGrid.cols)}
            </div>
          )}
        </section>
      ) : (
        <section>
          <div className="section-title">
            {t('layoutPreset')} · {t('layoutCount', layouts.length)}
          </div>
          <div className="ratio-row" style={{ marginBottom: 8 }}>
            <button type="button" className="ratio-btn" disabled={total <= 1} onClick={() => step(-1)}>
              {t('layoutPrev')}
            </button>
            <button type="button" className="ratio-btn" disabled={total <= 1} onClick={() => step(1)}>
              {t('layoutNext')}
            </button>
            <button type="button" className="ratio-btn" disabled={total <= 1} onClick={shuffle}>
              {t('layoutShuffle')}
            </button>
          </div>
          <div className="layout-grid">
            {layouts.map((item, index) => (
              <button
                key={item.id}
                type="button"
                className={`layout-card${index === layoutIndex ? ' is-active' : ''}`}
                onClick={() => setLayoutIndex(index)}
                title={item.name}
                aria-pressed={index === layoutIndex}
              >
                <LayoutThumb layout={item} active={index === layoutIndex} />
                <span className="layout-name">{item.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <div className="field-hint">
        {origMode
          ? `${t('currentLayout')}：${t('origGridCurrent')}（${origGrid.rows} × ${origGrid.cols}）`
          : `${t('currentLayout')}：${layout.name}`}
      </div>
    </>
  )
}
