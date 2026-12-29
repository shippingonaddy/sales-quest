import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import salesQuestApi from './api/sales-quest'
import { createFileStore } from './lib/file-store'
import { setStore } from './lib/repository'

// Local server. Saves to a folder on this machine, never to the live store.
setStore(createFileStore(process.env.DATA_DIR || './data'))

const app = new Hono()
app.route('/api/sales-quest', salesQuestApi)
app.get('/health', (c) => c.json({ status: 'ok' }))
if (process.env.NODE_ENV === 'production') app.use('/*', serveStatic({ root: './dist' }))

const port = parseInt(process.env.PORT || '3001', 10)
Bun.serve({ port, hostname: '127.0.0.1', fetch: app.fetch })
console.info(`Sales Quest API on http://localhost:${port}`)
