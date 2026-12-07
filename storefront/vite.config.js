import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/graphql': { target: 'https://localhost', changeOrigin: true, secure: false },
      '/media':   { target: 'https://localhost', changeOrigin: true, secure: false },
      '/chat': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        rewrite: p => p.replace(/^\/chat/, ''),
      },
    },
  },
})
