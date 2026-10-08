import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // svg 工具 chunk（svgo 引擎）约 563KB，属独立懒加载工具 chunk，按需加载不阻塞首屏
    chunkSizeWarningLimit: 600,
  },
})
