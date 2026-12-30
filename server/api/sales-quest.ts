import { Hono } from 'hono'
import type { Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { ZodType, ZodTypeDef } from 'zod'
import {
  DeleteDealSchema, EMPTY_LEDGER, ImportSchema, SaveDealsSchema, SaveThemeSchema, SettingsSchema, SignInSchema, type Ledger,
} from '../lib/types'
import {
  callerKey, clearMisses, endSession, isLockedOut, passcodeMatches, recordMiss,
  requireSession, startSession,
} from '../lib/auth'
import { clearLedger, ConflictError, readLedger, updateLedger } from '../lib/repository'
import { applyDeals, saveEdits, StaleDealError } from '../lib/record'

const app = new Hono()
const MAX_BODY_BYTES = 2 * 1024 * 1024

class BadRequest extends Error {}

// ─── Guards ───────────────────────────────────────────────────────────────────

app.use('/*', async (c, next) => {
  // Same site only. Browsers set this header themselves; pages cannot fake it.
  if (c.req.header('Sec-Fetch-Site') === 'cross-site') {
    return c.json({ success: false, error: 'Not allowed' }, 403)
  }
  await next()
  c.header('Cache-Control', 'no-store')
})

app.use('/*', bodyLimit({
  maxSize: MAX_BODY_BYTES,
  onError: (c) => c.json({ success: false, error: 'That file is too big' }, 413),
}))

app.onError((error, c) => {
  if (error instanceof BadRequest) return c.json({ success: false, error: error.message }, 400)
  if (error instanceof StaleDealError) return c.json({ success: false, error: error.message }, 409)
  if (error instanceof ConflictError) {
    return c.json({ success: false, error: 'Another device was saving. Try again.' }, 409)
  }
  console.error(JSON.stringify({ level: 'error', message: error.message, context: c.req.query('action') ?? 'read' }))
  return c.json({ success: false, error: 'The server had a problem. Nothing was changed.' }, 500)
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function readBody<T>(c: Context, schema: ZodType<T, ZodTypeDef, unknown>): Promise<T> {
  let body: unknown
  try { body = await c.req.json() } catch { throw new BadRequest('That request could not be read') }
  const result = schema.safeParse(body)
  if (!result.success) {
    const issue = result.error.issues[0]
    const message = issue?.message ?? 'Check the form'
    const [list, index] = issue?.path ?? []
    const isOneOfMany = list === 'deals' && typeof index === 'number' && (body as { deals: unknown[] }).deals.length > 1
    throw new BadRequest(isOneOfMany ? `Deal ${index + 1}: ${message}` : message)
  }
  return result.data
}

const reply = (c: Context, data: Ledger): Response => c.json({ success: true, data })

// ─── Actions ──────────────────────────────────────────────────────────────────

async function signIn(c: Context): Promise<Response> {
  const key = callerKey(c)
  if (isLockedOut(key)) {
    return c.json({ success: false, error: 'Too many tries. Wait 15 minutes.' }, 429)
  }
  // Counted before anything is awaited, so a burst of guesses cannot slip past.
  recordMiss(key)
  const { passcode } = await readBody(c, SignInSchema)
  if (!(await passcodeMatches(passcode))) {
    return c.json({ success: false, error: 'That didn’t work.' }, 401)
  }
  clearMisses(key)
  await startSession(c)
  return c.json({ success: true })
}

async function change(c: Context, action: string | undefined): Promise<Response> {
  const now = new Date().toISOString()
  const day = now.slice(0, 10)

  if (action === 'save_deals') {
    const { deals } = await readBody(c, SaveDealsSchema)
    return reply(c, await updateLedger((ledger) => saveEdits(ledger, deals, now), day))
  }
  if (action === 'import') {
    const { deals, settings } = await readBody(c, ImportSchema)
    return reply(c, await updateLedger(
      (ledger) => ({ ...applyDeals(ledger, deals, now), settings: settings ?? ledger.settings }), day,
    ))
  }
  if (action === 'delete_deal') {
    const { id } = await readBody(c, DeleteDealSchema)
    return reply(c, await updateLedger(
      (ledger) => ({ ...ledger, deals: ledger.deals.filter((deal) => deal.id !== id) }), day,
    ))
  }
  if (action === 'save_settings') {
    const settings = await readBody(c, SettingsSchema)
    return reply(c, await updateLedger((ledger) => ({ ...ledger, settings }), day))
  }
  if (action === 'save_theme') {
    // Only the theme is sent, so an old copy of the pay plan can never ride along.
    const { theme } = await readBody(c, SaveThemeSchema)
    return reply(c, await updateLedger(
      (ledger) => ({ ...ledger, settings: ledger.settings && { ...ledger.settings, theme } }), day,
    ))
  }
  if (action === 'delete_all') {
    await clearLedger()
    return reply(c, EMPTY_LEDGER)
  }
  return c.json({ success: false, error: 'This page is out of date. Refresh it.' }, 409)
}

// ─── Routes ───────────────────────────────────────────────────────────────────

// Using the app keeps it signed in; 30 days without a visit signs it out.
app.get('/', requireSession, async (c) => {
  await startSession(c)
  return reply(c, await readLedger())
})

app.post('/', async (c, next) => {
  const action = c.req.query('action')
  if (action === 'sign_in') return signIn(c)
  if (action === 'sign_out') { endSession(c); return c.json({ success: true }) }
  return next()
}, requireSession, (c) => change(c, c.req.query('action')))

export default app;
