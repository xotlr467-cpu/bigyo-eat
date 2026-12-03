import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  server: {
    // 개발 중 /api 요청을 백엔드로 넘긴다.
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
})
