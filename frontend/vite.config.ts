import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // GitHub Pages serves the app from /glo_supply_ai/
  base: '/glo_supply_ai/',
  server: {
    // optional FastAPI backend (AI copilot) during local development
    proxy: { '/api': { target: 'http://127.0.0.1:8001', changeOrigin: true } },
  },
  // one ~180 kB gzip bundle, a third of it the Natural Earth topology; no need to split
  build: { chunkSizeWarningLimit: 700 },
})
