import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => ({
  plugins: [vue(), tailwindcss()],
  build: { outDir: mode === 'public' ? 'dist-public' : 'dist' },
  server: { proxy: { '/api': { target: 'http://127.0.0.1:4310', changeOrigin: false } } },
}))
