import { type ComponentType } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { getToolById } from '../data/tools'
import GenericToolPage from './GenericToolPage'
import { VideoConverter, StreamCopy, ExtractAudio, VideoCompress, VideoResize, AudioCompress, RemoveSubtitles } from './simple-special'
import { BatchTranscode, BatchCompress, VideoMerger, AudioMerger, ImageToVideo, ImageToGif } from './multi-file'
import { VideoTrimmer, VideoSplitter, AudioTrimmer } from './timeline'
import { VideoCrop, AddWatermark, RemoveWatermark, VideoColor, AddText, AddSubtitles } from './visual-edit'
import { VideoToGif } from './gif-tools'
import { ThumbnailExtract, AddBgm } from './misc'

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

export default function SpecialToolPage() {
  const { id } = useParams<{ id: string }>()

  // GIF 压缩统一由图片工坊的高速 gifsicle 引擎承接
  if (id === 'gif-compress') {
    return <Navigate to="/?mode=gif" replace />
  }

  const tool = getToolById(id || '')

  if (!tool) {
    return (
      <div className="text-center py-16">
        <p style={{ color: 'var(--ks-text-secondary)' }}>工具不存在</p>
        <Link to="/video" className="btn-primary mt-4 inline-flex">
          返回音视频工坊
        </Link>
      </div>
    )
  }

  if (tool.pageType === 'generic') {
    return <GenericToolPage />
  }

  const Component = SPECIAL_COMPONENTS[tool.id]
  if (!Component) {
    return (
      <div className="text-center py-16">
        <p style={{ color: 'var(--ks-text-secondary)' }}>该工具正在准备中</p>
        <Link to="/video" className="btn-primary mt-4 inline-flex">
          返回音视频工坊
        </Link>
      </div>
    )
  }

  return <Component />
}
