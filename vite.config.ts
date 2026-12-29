import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

// The built page may only load code, fonts and data from its own address.
const CONTENT_POLICY = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:", "font-src 'self' data:", "connect-src 'self'",
  "object-src 'none'", "base-uri 'none'", "form-action 'self'",
].join('; ')

const contentPolicy: Plugin = {
  name: 'content-policy',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CONTENT_POLICY }, injectTo: 'head-prepend' },
  ],
}

export default defineConfig({
  plugins: [react(), contentPolicy],
  server: {
    port: 5180,
    proxy: {
      '/api': 'http://localhost:3001',
    },
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
  },
  build: {
    outDir: 'dist',
  },
})
