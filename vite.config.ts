import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const api = `http://localhost:${process.env.PORT ?? 3100}`

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Fonts stay files: the CSP (font-src 'self') refuses data: URIs.
  build: { assetsInlineLimit: 0 },
  resolve: {
    alias: {
      '@shared': path.resolve(import.meta.dirname, 'src/shared'),
      '@': path.resolve(import.meta.dirname, 'src/client'),
    },
  },
  server: {
    host: true,
    proxy: {
      '/api': api,
      '/socket.io': { target: api, ws: true },
    },
  },
})
