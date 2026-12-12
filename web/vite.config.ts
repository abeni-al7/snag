import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Analysis runs in the page; the share server is the only backend. In
// development it runs on 8797 and Vite proxies /api to it; the hosted build
// calls it on Render (VITE_SNAG_API).
export default defineConfig({
  plugins: [react()],
  server: { port: 5187, watch: { ignored: ['!**/core/src/**'] }, fs: { allow: ['..'] }, proxy: { '/api': { target: 'http://127.0.0.1:8797', changeOrigin: true } } },
  build: { outDir: 'dist', emptyOutDir: true, sourcemap: false },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
})
