# SESSION.md — Current Build State
# Overwrite at END of every session. Read at START of every session.

---

## Last Updated
2026-05-31 — Full session complete. ui-redesign merged to main. 12 commits shipped. Live on production.

## Current Phase
MVP Beta — stable, data-correct, fully deployed. Ready for beta testers.

---

## Active Branch
main — all ui-redesign commits merged via fast-forward. HEAD at ad594ea.

## Git Log — all commits this session (newest first)
```
ad594ea feat: add thousands separators to all currency displays
c4b7943 feat: add email change to account settings
f5e3dff feat: add display name capture, profile editing, and sign out
5bf8c50 fix: persist imported bonuses to Supabase on import
307ea10 feat: promote total down collected to standalone green card
0c4ecb9 feat: remove galactic sector tag and add dynamic level title progression
3321cb5 feat: add pay period end date to settings and use explicit window in getPayPeriodRange
deac39e fix: pay period revenue fetches across month boundary for biweekly periods
04b9c39 fix: remove stale commissionSnapshot branch from server all-time total
621b88d fix: down payment input visible on all commission plan types
cd310a9 feat: add total down payment tracker
db0ea6f fix: commission recalculates dynamically against current plan
```

## tsc Status
- PASSING — zero errors on ad594ea (main)

---

## Deployed State
- Production (main @ ad594ea): https://sales-quest-app-ci4d.vercel.app — LIVE ✅
- Backend: 401 ✅ — Edge Function operational, auth gate working
- Smoke test: passed manually on Vercel preview before merge

## ui-redesign Branch
- Merged to main via fast-forward — no conflicts
- Branch can be deleted or kept as future sandbox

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

## MCP Servers
- `@allpepper/memory-bank-mcp` — user scope, active
- `refactor-ts` (`@stefan-nitu/mcp-refactor-typescript`) — user scope, active
- `context7` — user scope, active (API key in ~/.zshrc as CTX7_API_KEY)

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
- Allowed redirect URLs includes: https://sales-quest-app-ci4d-*.vercel.app/** (wildcard for preview deployments)

### Vercel
- Project ID: prj_4Yp003CmWmkzBZkAjxkgWCELaL5g
- Repo: github.com/shippingonaddy/sales-quest → main → auto-deploys
- Env vars: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY
- CLI: installed globally (vercel@54.6.1), authenticated as shippingonaddy, scope shippingonaddys-projects

---

## Commission System

### Calculation (fully dynamic — commissionSnapshot DEAD)
- `getSaleCommission` in src/lib/commission.ts — always uses passed-in settings, no snapshot branch
- Server all-time total handler: commissionSnapshot branch removed (04b9c39) — uses current settings for all historical sales
- commissionSnapshot field preserved on Sale type for backward compat but IGNORED everywhere

### Pay Period
- `CommissionSettings.payPeriodEnd?: string` added (3321cb5)
- `DEFAULT_SETTINGS.payPeriodEnd: ""` added
- `getPayPeriodRange` logic:
  - If payPeriodStart + payPeriodEnd both set → use as explicit window
  - If only payPeriodStart → walk forward by period length (weekly=7d, biweekly=14d)
  - If neither → calendar month fallback
- Adjacent month fetched transparently when biweekly window crosses month boundary (deac39e)
  - `adjacentMonthDataQuery` in SalesQuest.tsx fetches prior month data
  - `payPeriodSales` merges state.sales + adjacent month sales before pay period filter

### Down Payment
- Input visible in SaleModal for ALL commission plan types (621b88d)
- `Total Down Collected`: standalone col-span-2 GLASS.green card between Streak row and XP bar (307ea10)
  - Calculates: `state.sales.reduce((t, s) => t + (s.downPayment || 0), 0)`
  - Old inline text line inside Total Sales card: removed

---

## Auth and Profile

### Auth method
- Magic link only — `supabase.auth.signInWithOtp({ email })`
- No signUp call, no passwords anywhere
- Supabase creates account on first OTP use automatically

### Name capture (f5e3dff)
- `NamePrompt` component in src/App.tsx
- Shown after first login if `user_metadata.full_name` is absent
- Calls `supabase.auth.updateUser({ data: { full_name: value } })` on confirm
- Skipped entirely if full_name already exists
- AppShell flow: no session → SignInOverlay | no full_name → NamePrompt | else → SalesQuest

### Drawer display (f5e3dff)
- Avatar: `(full_name[0] ?? email[0] ?? "A").toUpperCase()`
- Display name: `full_name ?? email.split("@")[0] ?? "User"`
- Subtext: `Level {level} · {xp} XP`

### Settings Account section (f5e3dff + c4b7943)
- Positioned at top of SettingsScreen, above Commission structure
- Display name input: pre-filled from `initialDisplayName` prop, Save calls `supabase.auth.updateUser({ data: { full_name } })`
- Email input: pre-filled from `initialEmail` prop, Update calls `supabase.auth.updateUser({ email })`
  - Success toast: "Confirmation sent to your new email address"
  - Error toast: Supabase error message
- Sign out button: calls `supabase.auth.signOut()`, single tap, no confirmation
  - Styled destructive: rgba(239,68,68,0.07) bg, red-400 text

### SettingsScreen props
- `initialDisplayName?: string` — passed as `user?.user_metadata?.full_name ?? ""`
- `initialEmail?: string` — passed as `user?.email ?? ""`
- `onToast?: (msg, type) => void` — passed as `showToast`

---

## UI Changes

### Header
- "Galactic Sector 7-G" `<p>` tag: REMOVED (0c4ecb9)

### Level progression (0c4ecb9)
- src/lib/levels.ts — `getLevelTitle(level: number): string`
- Table: 1=Recruit, 2=Cadet, 3=Pilot, 4=Navigator, 5=Ranger, 6=Specialist, 7=Voyager, 8=Commander, 9=Captain, 10=Admiral, 11=Ace, 12=Elite, 13=Veteran, 14=Legend, 15=Mythic, 16+=Galactic
- XP bar renders: `Level {level} {getLevelTitle(level)} — {xp} XP`

### Currency formatting (ad594ea)
- src/lib/format.ts — `formatCurrency(value: number): string`
  - `"$" + Math.round(value).toLocaleString("en-US")`
- All 9 currency display sites updated: SalesQuest.tsx (7), SwipeSaleCard.tsx (1), SaleModal.tsx (1)
- $12500 → $12,500 everywhere

---

## Critical File State

### src/App.tsx
- AuthProvider, NamePrompt, SignInOverlay, AppShell
- NamePrompt: shown post-auth if full_name missing, calls updateUser on confirm
- No Clerk references. No Railway references.

### src/pages/SalesQuest.tsx — 826 lines (extraction target, do not add logic)
- Imports: getLevelTitle, formatCurrency, saveBonus all added this session
- importData: loops imported.bonuses, calls saveBonus() for each → persists to Supabase (5bf8c50)
- SettingsScreen call: passes initialDisplayName, initialEmail, onToast
- Do NOT add logic here — Phase 3 extraction target

### src/components/SettingsScreen.tsx
- Account section at top: display name + email + sign out
- supabase imported directly for auth operations
- Props: settings, onSave, onboarding?, initialDisplayName?, initialEmail?, onToast?

### src/components/SaleModal.tsx
- Down payment input always visible for all commission plan types

### src/lib/levels.ts — NEW
- getLevelTitle(level): string — 16-tier progression table

### src/lib/format.ts — NEW
- formatCurrency(value): string — thousands separator, rounds to integer

### server/api/sales-quest.ts
- Routes: GET / (list_months, all_time_total, month data), POST / (save_bonus, delete_bonus, save_settings, save monthly data)
- all_time_total: uses current settings, no commissionSnapshot branch
- Routes defined at '/' — do not change paths

---

## Backup Tab Status
- Export JSON: ✅ fully wired — fetches all months, downloads JSON
- Import JSON (current month): ✅ wired — sales POST to server, bonuses loop saveBonus() to Supabase
- Import JSON (archived months): ⚠️ deferred — server enforces current-month-only writes (403 on other months)
- PDF Statement: ❌ stub — showToast("PDF export coming soon.") only, no implementation
- Sync Status: ✅ read-only display

---

## src/components/ (Phase 3 complete)
- Background.tsx
- ToastContainer.tsx
- SwipeSaleCard.tsx — uses formatCurrency
- AddBonusModal.tsx
- SaleModal.tsx — down payment always visible, uses formatCurrency
- SettingsScreen.tsx — Account section with display name, email, sign out

## src/hooks/ (Phase 3 complete)
- useToast.ts

## src/lib/
- api-client.ts — typed fetcher functions incl. saveBonus
- commission.ts — fully dynamic, no commissionSnapshot
- constants.ts — DEFAULT_SETTINGS includes payPeriodEnd: ""
- date.ts — date utilities
- format.ts — formatCurrency (NEW)
- levels.ts — getLevelTitle (NEW)
- react-query.ts — QueryClient singleton
- session.ts — SessionContext, useSession
- supabase.ts — Supabase client
- theme.ts — color tokens, GLASS utilities

---

## Known Tech Debt (do not worsen)
- alert() in 5 places — toast system exists, needs wiring
- glassCard / hexToRgb called inline in JSX — not memoized
- dist/ committed to repo — Railway leftover, remove when safe
- isLocalMode dead code — hardcoded false, never set
- N+1 fetch: calculateTotalCommission fetches every month individually
- Sequential load chain: list_months resolves before main data fetch
- getPayPeriodRange uses new Date() directly — should use toUserTz()
- Split halving in SettingsScreen: dead UI — hardcoded static checkmark, no toggle

---

## Deferred Work
- PDF statement — showToast stub exists, no implementation
- Multi-month bulk import — server enforces current-month-only, needs new endpoint
- Role system — rep / dealer_principal role gates via Supabase RLS (not started)
- Domain — salesquest.app or salesquest.io (not purchased)
- Beta tester onboarding — app is stable and ready
