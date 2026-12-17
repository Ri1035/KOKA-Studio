import { type ComponentType, useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { AlertCircle, History, Search, Star, X } from 'lucide-react'
import { CATEGORY_LABELS, TOOLS, TOTAL_TOOLS, getToolById, type ToolCategory, type ToolMeta } from '../data/tools'
import { useFavorites } from '../hooks/useFavorites'
import HistoryPanel from './HistoryPanel'
import ErrorLogPanel from './ErrorLogPanel'
import { ToolIcon } from './ToolIcon'
import GenericToolPage from '../tools/GenericToolPage'
import { VideoConverter, StreamCopy, ExtractAudio, VideoCompress, VideoResize, AudioCompress, RemoveSubtitles } from '../tools/simple-special'
import { BatchTranscode, BatchCompress, VideoMerger, AudioMerger, ImageToVideo, ImageToGif } from '../tools/multi-file'
import { VideoTrimmer, VideoSplitter, AudioTrimmer } from '../tools/timeline'
import { VideoCrop, AddWatermark, RemoveWatermark, VideoColor, AddText, AddSubtitles } from '../tools/visual-edit'
import { VideoToGif } from '../tools/gif-tools'
import { ThumbnailExtract, AddBgm } from '../tools/misc'
import '../video.css'

type FilterCat = 'all' | 'favorites' | ToolCategory

const CATEGORY_ORDER: ToolCategory[] = ['convert', 'video', 'audio']
const LAST_VIDEO_TOOL_KEY = 'koka_video_last_v1'

const SPECIAL_COMPONENTS: Record<string, ComponentType> = {
  'video-converter': VideoConverter,
  'stream-copy': StreamCopy,
  'extract-audio': ExtractAudio,
  'video-compress': VideoCompress,
  'video-resize': VideoResize,
  'audio-compress': AudioCompress,
  'remove-subtitles': RemoveSubtitles,
  'batch-transcode': BatchTranscode,
  'batch-compress': BatchCompress,
  'video-merger': VideoMerger,
  'audio-merger': AudioMerger,
  'image-to-video': ImageToVideo,
  'image-to-gif': ImageToGif,
  'video-trimmer': VideoTrimmer,
  'video-splitter': VideoSplitter,
  'audio-trimmer': AudioTrimmer,
  'video-crop': VideoCrop,
  'add-watermark': AddWatermark,
  'remove-watermark': RemoveWatermark,
  'video-color': VideoColor,
  'add-text': AddText,
  'add-subtitles': AddSubtitles,
  'video-to-gif': VideoToGif,
  'thumbnail-extract': ThumbnailExtract,
  'add-bgm': AddBgm,
}

function loadLastVideoToolId(): string {
  try {
    const saved = localStorage.getItem(LAST_VIDEO_TOOL_KEY)
    if (saved && saved !== 'gif-compress' && getToolById(saved)) return saved
  } catch {
    /* ignore */
  }
  return 'video-converter'
}

/** 持久化双栏音视频工作台（作为 /video 布局路由承载全部 52 项工具，切换工具不卸载侧栏、保留搜索与分类态） */
export function VideoWorkbench() {
  const { id: paramId } = useParams<{ id: string }>()
  const resolvedId = paramId ?? loadLastVideoToolId()
  const activeTool = getToolById(resolvedId)

  const { favorites, toggleFavorite, isFavorite } = useFavorites()
  const [cat, setCat] = useState<FilterCat>('all')
  const [query, setQuery] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [showErrors, setShowErrors] = useState(false)

  useEffect(() => {
    if (!activeTool || activeTool.id === 'gif-compress') return
    try {
      localStorage.setItem(LAST_VIDEO_TOOL_KEY, activeTool.id)
    } catch {
      /* ignore */
    }
  }, [activeTool])

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase()
    const matchQuery = (tool: ToolMeta) => {
      if (!q) return true
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.nameEn.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.tags.some((tag) => tag.toLowerCase().includes(q))
      )
    }

    if (cat === 'favorites') {
      const favTools = TOOLS.filter((t) => favorites.includes(t.id) && matchQuery(t))
      return favTools.length > 0 ? [{ key: 'favorites', label: '我的收藏', items: favTools }] : []
    }

    const cats = cat === 'all' ? CATEGORY_ORDER : [cat]
    return cats
      .map((c) => ({
        key: c,
        label: CATEGORY_LABELS[c].zh,
        items: TOOLS.filter((t) => t.category === c && matchQuery(t)),
      }))
      .filter((g) => g.items.length > 0)
  }, [cat, favorites, query])

  // GIF 压缩统一由图片工坊的高速 gifsicle 引擎承接
  if (resolvedId === 'gif-compress') {
    return <Navigate to="/?mode=gif" replace />
  }

  const activeFav = activeTool ? isFavorite(activeTool.id) : false
  const SpecialComponent = activeTool ? SPECIAL_COMPONENTS[activeTool.id] : undefined

  return (
    <div className="video-scope animate-fade-in">
      <div className="video-workbench">
        <aside className="video-sidebar" aria-label="音视频工具导航">
          <div className="video-sidebar-top">
            <div className="video-search-box">
              <Search size={14} className="video-search-icon" />
              <input
                type="text"
                className="video-search-input"
                placeholder={`搜索 ${TOTAL_TOOLS} 个音视频工具…`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="video-search-clear"
                  aria-label="清空搜索"
                  onClick={() => setQuery('')}
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <div className="video-cat-pills" role="tablist" aria-label="音视频分类">
              {(
                [
                  { id: 'all', label: '全部' },
                  { id: 'convert', label: '转换' },
                  { id: 'video', label: '视频' },
                  { id: 'audio', label: '音频' },
                  { id: 'favorites', label: '收藏' },
                ] as { id: FilterCat; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`video-cat-pill${cat === tab.id ? ' active' : ''}`}
                  onClick={() => setCat(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <nav className="video-sidebar-nav">
            {grouped.length === 0 ? (
              <p className="video-sidebar-empty">
                {cat === 'favorites' ? '暂未收藏工具，点击星标即可收藏' : '未匹配到相关工具'}
              </p>
            ) : (
              grouped.map((g) => (
                <div key={g.key} className="video-nav-group">
                  <span className="video-nav-group-label">
                    <span>{g.label}</span>
                    <span>{g.items.length}</span>
                  </span>
                  {g.items.map((tool) => {
                    const isActive = activeTool?.id === tool.id
                    const fav = isFavorite(tool.id)
                    const to = tool.id === 'gif-compress' ? '/?mode=gif' : `/video/tool/${tool.id}`
                    return (
                      <div key={tool.id} className={`video-nav-row${isActive ? ' active' : ''}`}>
                        <Link
                          to={to}
                          className="video-nav-link"
                          aria-current={isActive ? 'page' : undefined}
                        >
                          <ToolIcon toolId={tool.id} category={tool.category} size={13} boxSize={24} />
                          <span className="video-nav-link-text">{tool.name}</span>
                        </Link>
                        <button
                          type="button"
                          className={`video-fav-btn${fav ? ' is-fav' : ''}`}
                          title={fav ? '取消收藏' : '加入收藏'}
                          onClick={() => toggleFavorite(tool.id)}
                        >
                          <Star size={12} fill={fav ? '#f59e0b' : 'none'} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              ))
            )}
          </nav>

          <div className="video-sidebar-footer">
            <button type="button" className="video-foot-btn" onClick={() => setShowHistory(true)}>
              <History size={13} /> 处理历史
            </button>
            <button type="button" className="video-foot-btn" onClick={() => setShowErrors(true)}>
              <AlertCircle size={13} /> 错误日志
            </button>
          </div>
        </aside>

        <main className="video-main">
          {activeTool ? (
            <>
              <header className="video-main-header">
                <div className="video-main-title-wrap">
                  <ToolIcon toolId={activeTool.id} category={activeTool.category} size={19} boxSize={40} />
                  <div>
                    <div className="video-main-title-row">
                      <h1 className="video-main-title">{activeTool.name}</h1>
                      <span className="video-main-cat">{CATEGORY_LABELS[activeTool.category].zh}</span>
                    </div>
                    <p className="video-main-desc">{activeTool.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="apple-btn apple-btn-secondary apple-btn-sm"
                  onClick={() => toggleFavorite(activeTool.id)}
                >
                  <Star size={14} color={activeFav ? '#f59e0b' : undefined} fill={activeFav ? '#f59e0b' : 'none'} />
                  {activeFav ? '已收藏' : '收藏'}
                </button>
              </header>
              <div className="video-main-scroll">
                {activeTool.pageType === 'generic' ? (
                  <GenericToolPage key={activeTool.id} forcedId={activeTool.id} />
                ) : SpecialComponent ? (
                  <SpecialComponent key={activeTool.id} />
                ) : (
                  <div className="video-not-found">
                    <p>该工具正在准备中</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="video-not-found">
              <p>未找到对应音视频工具，请从左侧导航选择</p>
              <Link to="/video/tool/video-converter" className="btn-primary inline-flex">
                打开视频格式转换
              </Link>
            </div>
          )}
        </main>
      </div>

      {showHistory && <HistoryPanel onClose={() => setShowHistory(false)} />}
      {showErrors && <ErrorLogPanel onClose={() => setShowErrors(false)} />}
    </div>
  )
}
