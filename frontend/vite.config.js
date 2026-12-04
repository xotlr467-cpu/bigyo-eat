import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 개발 서버는 /api, /uploads 요청을 백엔드(기본 4000)로 넘긴다
const backend = process.env.VITE_BACKEND_URL || 'http://localhost:4000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': backend,
      '/uploads': backend,
    },
  },
});
