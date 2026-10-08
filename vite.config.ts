import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    // 大 chunk 均为按需懒加载的工具库（SVGO 引擎、mermaid 图类型布局、shiki 语言包），
    // 只在用户访问对应工具时下载，不阻塞首屏与主包体积
    chunkSizeWarningLimit: 1500,
  },
})
