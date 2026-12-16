import { Github, Mail, ShieldCheck, X } from 'lucide-react'
import { APP_AUTHOR, APP_EMAIL, APP_NAME, APP_PROFILE, APP_REPO, APP_VERSION } from '../version'

interface Props {
  onClose: () => void
}

export function AboutModal({ onClose }: Props) {
  return (
    <div className="ks-modal-backdrop animate-fade-in" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="ks-modal animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="ks-modal-close" onClick={onClose} aria-label="关闭">
          <X size={16} />
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
          <img src="/logo.svg" alt={APP_NAME} style={{ width: 44, height: 44, objectFit: 'contain' }} />
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <strong style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>{APP_NAME}</strong>
              <span className="ks-version-pill">{APP_VERSION}</span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--ks-text-secondary)' }}>
              图片处理 · 框选消除 · 拼图工坊 · 音视频 · 开发工具
            </p>
          </div>
        </div>

        <p style={{ fontSize: 13.5, color: 'var(--ks-text-secondary)', marginBottom: 18, lineHeight: 1.6 }}>
          所有图片编解码、框选消除、拼图合成、音视频转换及开发编码工具均基于浏览器本地计算与 WebAssembly 完成，文件绝不上传。
        </p>

        <div
          style={{
            padding: '12px 14px',
            borderRadius: 12,
            background: 'var(--ks-bg-subtle)',
            marginBottom: 16,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ color: 'var(--ks-text-secondary)' }}>开发者</span>
            <strong style={{ fontWeight: 600 }}>{APP_AUTHOR}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
            <span style={{ color: 'var(--ks-text-secondary)' }}>隐私模式</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--ks-success)', fontWeight: 500 }}>
              <ShieldCheck size={14} /> 纯本地离线处理
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          <a
            href={APP_PROFILE}
            target="_blank"
            rel="noreferrer"
            className="apple-btn apple-btn-secondary apple-btn-sm"
          >
            <Github size={14} /> GitHub 主页
          </a>
          <a
            href={APP_REPO}
            target="_blank"
            rel="noreferrer"
            className="apple-btn apple-btn-secondary apple-btn-sm"
          >
            <Github size={14} /> 项目仓库
          </a>
          <a
            href={`mailto:${APP_EMAIL}`}
            className="apple-btn apple-btn-secondary apple-btn-sm"
          >
            <Mail size={14} /> {APP_EMAIL}
          </a>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 12, color: 'var(--ks-text-tertiary)' }}>MIT License © 2026 {APP_AUTHOR}</span>
          <button type="button" className="apple-btn apple-btn-primary apple-btn-sm" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  )
}
