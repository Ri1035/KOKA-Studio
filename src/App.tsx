import { Suspense, lazy, useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { Shell } from './app/Shell'
import { initErrorMonitoring } from './modules/video/lib/errorLog'

const PhotoPage = lazy(() => import('./modules/photo/PhotoPage'))
const EraserPage = lazy(() => import('./modules/eraser/EraserPage'))
const CollagePage = lazy(() => import('./modules/collage/CollagePage'))
const VideoHomePage = lazy(() => import('./modules/video/VideoHomePage'))
const ToolsHomePage = lazy(() => import('./modules/tools/ToolsHomePage'))

function PageFallback() {
  return (
    <div style={{ padding: '64px 20px', textAlign: 'center', color: 'var(--ks-text-secondary)', fontSize: 13.5 }}>
      正在加载工作区…
    </div>
  )
}

export default function App() {
  useEffect(() => {
    initErrorMonitoring()
  }, [])

  return (
    <BrowserRouter>
      <Shell>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/" element={<PhotoPage />} />
            <Route path="/photo" element={<PhotoPage />} />
            <Route path="/eraser" element={<EraserPage />} />
            <Route path="/collage" element={<CollagePage />} />
            <Route path="/video" element={<VideoHomePage />}>
              <Route index element={null} />
              <Route path="tool/:id" element={null} />
            </Route>
            <Route path="/tools" element={<ToolsHomePage />}>
              <Route index element={null} />
              <Route path=":id" element={null} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Shell>
    </BrowserRouter>
  )
}
