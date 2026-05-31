# SESSION.md — Current Build State
# Overwrite at END of every session. Read at START of every session.

---

## Last Updated
2026-05-31 — PostHog analytics instrumentation, agent skills installed, custom domain added.

## Current Phase
MVP Beta — stable, data-correct, fully deployed. PostHog live. Domain pending DNS propagation.

---

## Active Branch
main — HEAD at 0151ab1

## Git Log — new commits this session (newest first)
```
0151ab1 chore: redeploy to pick up VITE_POSTHOG_KEY env var
87102c2 feat: add PostHog analytics instrumentation (amend — removed settings.local.json token)
c872f2f feat: add PostHog analytics instrumentation (original — superseded by 87102c2)
ad594ea feat: add thousands separators to all currency displays  ← previous session HEAD
```

## tsc Status
- PASSING — zero errors on 0151ab1 (main)

---

## Deployed State
- Production (main @ 0151ab1): https://sales-quest-app-ci4d.vercel.app — LIVE ✅
- Backend: 401 ✅ — Edge Function operational, auth gate working
- PostHog: LIVE ✅ — VITE_POSTHOG_KEY set in Vercel (Preview + Production), deployed
- Custom domain: salesquest.live — added to Vercel, DNS records added at Spaceship, awaiting propagation

---

## Pre-Flight Check (run FIRST every session)
```bash
curl -s -o /dev/null -w "%{http_code}" https://sales-quest-app-ci4d.vercel.app/api/sales-quest
```
Expected: `401`. If `500` or `404` — STOP. Run:
```bash
npx vercel@latest logs https://sales-quest-app-ci4d.vercel.app --token=<vercel-token>
```
Then grep SOLVED.md for the error.

---

## PostHog Analytics

### Initialization
- File: `src/main.tsx` lines 3–21
- Reads `import.meta.env.VITE_POSTHOG_KEY` — guarded by `if (posthogKey)`, silently skips if missing
- `api_host: 'https://us.i.posthog.com'`
- `session_recording: { maskAllInputs: false }`
- `capture_pageview: true`, `capture_pageleave: true`
- Runs before `ReactDOM.createRoot`

### User Identification
- File: `src/App.tsx`
- `posthog.identify(user.id, { email_domain: user.email.split('@')[1] })` — on getSession() resolve (line 22) and SIGNED_IN event (line 30)
- `posthog.reset()` — on SIGNED_OUT event (line 33)
- No full email, no name — PII-safe

### Events (all 5)
| Event | File | Line | Fires when |
|---|---|---|---|
| `magic_link_requested` | `src/App.tsx` | 120 | OTP email sent successfully |
| `settings_configured` | `src/components/SettingsScreen.tsx` | 48 | Save Settings clicked |
| `commission_structure_viewed` | `src/components/SettingsScreen.tsx` | 132 | Commission type button tapped |
| `sale_logged` | `src/components/SaleModal.tsx` | 43 | New sale saved (add mode only) |
| `sale_modal_abandoned` | `src/components/SaleModal.tsx` | 56 | X clicked after ≥1 field touched |

### Dependencies
- `posthog-js@1.376.5` — added to `dependencies` in `package.json`

### Environment Variables
- `VITE_POSTHOG_KEY` — frontend env var (VITE_ prefix), added to `.env.example`
- Set in Vercel: Preview + Production, added 2026-05-31
- Set locally in `.env` with `phc_yKjMG2NKYfJRF2rawoARFyE53N35MVLt58gdaoWJyghU`

---

## Custom Domain

### salesquest.live
- Added to Vercel project: `vercel domains add salesquest.live`
- Added to Vercel project: `vercel domains add www.salesquest.live`
- DNS records added at Spaceship:
  - `A` / `@` / `76.76.21.21`
  - `CNAME` / `www` / `cname.vercel-dns.com`
- Status: awaiting DNS propagation (not yet verified as of session end)
- Vercel will email when verified

### Check domain status
```bash
vercel domains inspect salesquest.live
```
Expected when ready: green checkmarks on DNS verification.

---

## Agent Skills Installed
Location: `.agents/skills/` (committed to repo, symlinked into `.claude/skills/`)

| Skill | Source | Installs |
|---|---|---|
| `vercel-react-best-practices` | `vercel-labs/agent-skills` | 439.5K |
| `supabase` | `supabase/agent-skills` | 97K |
| `supabase-postgres-best-practices` | `supabase/agent-skills` | 199.9K |
| `posthog-instrumentation` | `posthog/posthog-for-claude` | 1.1K |

### skills-lock.json
- Added to repo root — tracks installed skill versions

---

## MCP Servers (user scope, ~/.claude.json)
- `posthog` — `npx -y @posthog/mcp`, `POSTHOG_PERSONAL_API_KEY` set (mcpphx_...)
  - NOTE: requires full Claude Code restart to load. Tools: `mcp__posthog__*`
- `allPepper-memory-bank` — `npx -y @allpepper/memory-bank-mcp@latest`, root `/Users/arturogodoy/Documents/memory-bank`
- `refactor-ts` — `npx -y @stefan-nitu/mcp-refactor-typescript`
- `context7` — `npx -y @upstash/context7-mcp`, `CONTEXT7_API_KEY` set
- `sequential-thinking` — `npx -y @modelcontextprotocol/server-sequential-thinking`
- `grepai` — `grepai mcp-serve`

---

## Infrastructure (do not touch — all confirmed working)

### api/sales-quest.ts
```ts
import { Hono } from 'hono'
import { handle } from 'hono/vercel'
import salesQuestApi from '../server/api/sales-quest'
const app = new Hono()
app.route('/api/sales-quest', salesQuestApi)
export const config = { runtime: 'edge' }
export default handle(app)
```

### vercel.json
```json
{ "buildCommand": "bunx vite build", "outputDirectory": "dist" }
```

### server/lib/auth.ts
- Uses adminClient.auth.getUser(token) — no jose, no SUPABASE_JWT_SECRET

### server/lib/repository.ts
- Supabase Postgres only — no filesystem I/O

### Supabase
- URL: https://dswahknycqlvhredxqpy.supabase.co
- Tables: monthly_data, bonuses, settings — all RLS confirmed
- Email confirmation: DISABLED (must stay disabled)
- Allowed redirect URLs includes: https://sales-quest-app-ci4d-*.vercel.app/**

### Vercel
- Project ID: prj_4Yp003CmWmkzBZkAjxkgWCELaL5g
- Repo: github.com/shippingonaddy/sales-quest → main → auto-deploys
- Env vars in use: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY, VITE_POSTHOG_KEY
- Dead env vars (Neon leftover, not used): DATABASE_URL, POSTGRES_*, PGHOST, SUPABASE_JWT_SECRET
- CLI: vercel@54.6.1, authenticated as shippingonaddy, scope shippingonaddys-projects

---

## .gitignore — entries added this session
- `.claude/settings.local.json` — contains hardcoded Vercel token in allowlist, must never be committed

---

## Commission System

### Calculation (fully dynamic — commissionSnapshot DEAD)
- `getSaleCommission` in src/lib/commission.ts — always uses passed-in settings, no snapshot branch
- Server all-time total handler: uses current settings for all historical sales
- commissionSnapshot field preserved on Sale type for backward compat but IGNORED everywhere

### Pay Period
- `CommissionSettings.payPeriodEnd?: string` added
- `getPayPeriodRange`: explicit window if both start+end set, walk-forward if only start, calendar month fallback
- Adjacent month fetched transparently when biweekly window crosses month boundary

### Down Payment
- Input visible in SaleModal for ALL commission plan types
- `Total Down Collected`: standalone col-span-2 GLASS.green card

---

## Auth and Profile

### Auth method
- Magic link only — `supabase.auth.signInWithOtp({ email })`
- No signUp call, no passwords anywhere

### Name capture
- `NamePrompt` in src/App.tsx — shown after first login if user_metadata.full_name absent
- AppShell flow: no session → SignInOverlay | no full_name → NamePrompt | else → SalesQuest

### Settings Account section
- Display name + email + sign out at top of SettingsScreen

---

## Critical File State

### src/main.tsx
- PostHog init before ReactDOM.createRoot (lines 3–21)

### src/App.tsx
- posthog import line 4
- posthog.identify on session load + SIGNED_IN (lines 22, 30)
- posthog.reset() on SIGNED_OUT (line 33)
- magic_link_requested capture (line 120)

### src/pages/SalesQuest.tsx — 826 lines (extraction target, do not add logic)

### src/components/SaleModal.tsx
- posthog import line 3
- useRef touchedFields tracking
- sale_logged on add mode save (line 43)
- sale_modal_abandoned on close if fields touched (line 56)
- handleClose() on X button (replaces direct onClose)

### src/components/SettingsScreen.tsx
- posthog import line 3
- settings_configured in handleSave (line 48)
- commission_structure_viewed on type button onClick (line 132)

### src/lib/levels.ts — getLevelTitle(level): string — 16-tier progression
### src/lib/format.ts — formatCurrency(value): string — thousands separator

---

## Backup Tab Status
- Export JSON: ✅ fully wired
- Import JSON (current month + bonuses to Supabase): ✅ fully wired
- Import JSON (archived months): ⚠️ deferred
- PDF Statement: ❌ stub only
- Sync Status: ✅ read-only display

---

## Known Tech Debt (do not worsen)
- alert() in 5 places — toast system exists, not yet wired
- glassCard / hexToRgb called inline in JSX — not memoized
- dist/ committed to repo — Railway leftover, safe to remove
- isLocalMode dead code — hardcoded false, safe to delete
- N+1 fetch: calculateTotalCommission fetches every month individually
- Sequential load chain: list_months resolves before main data fetch
- getPayPeriodRange uses new Date() directly — should use toUserTz()
- Split halving in SettingsScreen: dead UI — hardcoded static checkmark
- SUPABASE_JWT_SECRET in Vercel — unused dead config
- Neon/Postgres env vars in Vercel — 36d old leftover, unused

---

## Deferred Work
- PDF statement implementation
- Multi-month bulk import — needs new server endpoint
- Role system — rep / dealer_principal via Supabase RLS (not started)
- salesquest.live DNS propagation — records added at Spaceship, awaiting Vercel verification email
- Beta tester onboarding — app is stable and ready
