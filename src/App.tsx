import { Route, Routes } from 'react-router-dom'
import AppLayout from './layouts/AppLayout'
import Home from './pages/Home'
import ToolPage from './pages/ToolPage'
import { TOOLS } from './routes'

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<Home />} />
        {TOOLS.map((tool) => (
          <Route key={tool.id} path={tool.path} element={<ToolPage tool={tool} />} />
        ))}
        <Route path="*" element={<Home />} />
      </Route>
    </Routes>
  )
}
