# CLAUDE.md — Sales Quest
# READ THIS ENTIRE FILE BEFORE TOUCHING ANY CODE

---

## 🚨 EMERGENCY GUARDRAILS — READ FIRST

- If the app is broken: **diagnose before touching code**. Read logs, check env vars, grep SOLVED.md first.
- Never make more than one change at a time
- Never touch auth code without explicit user confirmation
- Report findings and wait for instruction before acting

---

## 🚫 NEVER

- `rm`, `git reset --hard`, `drop`, `truncate`, or any destructive command without explicit confirmation
- `process.env` — always `import.meta.env` (Vite project)
- `localStorage` or `sessionStorage` in artifacts
- Add any Clerk references — Clerk is being removed, do not touch or re-add
- Add any Railway references — Railway is gone, Vercel is the deploy target
- Commit without `bunx tsc --noEmit` passing zero errors
- Modify more than one system at a time (auth, DB, UI = separate tasks)
- Add Supabase, PostHog, or any service outside Vercel — removed by the owner on 2026-12-29
- Put the passcode in code, docs, tests, or commits — this repo is PUBLIC. It lives in `APP_PASSCODE` only
- Hint at the passcode anywhere in the app
- Push with TypeScript errors — Vercel may serve a broken cached bundle with no obvious error
- Use `new Date()` directly — always use `toUserTz()` helper
- Place hook calls after conditional early returns (causes React error #310)
- Modify `server/lib/auth.ts` without explicit user permission
- Hardcode API keys, tokens, or secrets — all go in environment variables
- Assume any unspecified implementation detail (providers, services, libraries) — stop and ask first
- Expose stack traces or file paths to the client
- Use `alert()` for user feedback — use the toast system

---

## ✅ ALWAYS

- Read SOLVED.md before starting any task
- Read SESSION.md to load current state
- Grep the specific file before editing it
- Run `bunx tsc --noEmit` after every single change
- Commit working state before starting a new feature
- Prefix all terminal commands: `cd /Users/arturogodoy/Documents/sales-quest-app &&`
- Use Vercel for everything: one JSON ledger in a private Blob store
- Treat a failed read as a failure. Never save over the ledger because a read came back empty
- Update SESSION.md at the end of every task
- Validate all user inputs with Zod at API boundaries
- Use parallel `Promise.all` for independent async calls
- Handle errors explicitly — never swallow silently
- One task at a time. Finish it. Commit. Then next.
- Before editing any file, grep it first: `grep -n "keyword" path/to/file`
- Before diagnosing any error, grep SOLVED.md for related keywords first

---

## 📦 Stack

| Layer | Technology |
|---|---|
| Frontend | React/TSX + Vite |
| Backend | Hono + Bun |
| Auth | One passcode (`APP_PASSCODE`), signed HttpOnly cookie |
| Storage | Vercel Blob, private store (local dev uses `./data`) |
| Deploy | Vercel |
| Runtime | Vercel Edge Function (`api/sales-quest.ts`) |

**Currently deployed:** `sales-quest-app-ci4d.vercel.app`
**GitHub:** `shippingonaddy/sales-quest-app` → `main` branch → auto-deploys to Vercel

---

## ⚠️ Known Failure Patterns — Check Before Every Commit

### 1. React Error #310 — Hooks after conditional returns
All hooks (`useMemo`, `useCallback`, `useEffect`, etc.) must appear **before** any conditional early returns. Violated once on March 26 2026 — caused full production black screen.
```tsx
// ✅ hooks first
const value = useMemo(() => ..., [])
if (!session) return null

// ❌ hooks after guard
if (!session) return null
const value = useMemo(() => ..., [])
```

### 2. process.env in Vite
`process` does not exist in browsers. Always `import.meta.env.VITE_*`. A `process.env` in `index.html` crashes before React loads.

### 3. Vite must dedupe React
`vite.config.ts` must keep `resolve: { dedupe: ['react', 'react-dom'] }`. Without it, duplicate React instances cause hook violations.

### 4. TypeScript before push
`bunx tsc --noEmit` must exit zero before every commit. Vercel may build successfully but serve a broken cached bundle with no obvious error.

### 5. Hook extraction dep arrays
When moving functions to `lib/` files, verify they are not referenced inside hook dependency arrays. Stable module-level exports do not belong in dep arrays.

### 6. Env var name mismatch
Always use `VITE_` prefix for any frontend env var. Verify `.env.example` matches actual usage after any env var change.

---

## 📁 File Structure

```
api/sales-quest.ts            ← Vercel entry (locked)
server/api/sales-quest.ts     ← Routes and actions
server/lib/auth.ts            ← Passcode, session cookie, guess limit
server/lib/repository.ts      ← Ledger storage (Vercel Blob)
server/lib/file-store.ts      ← Ledger storage for local dev and tests
server/lib/record.ts          ← Server-stamped deal history
server/lib/types.ts           ← Zod schemas, the source of every type
src/lib/commission.ts         ← All pay math, in whole cents
src/lib/progress.ts           ← XP, streaks, badges and wins, worked out from the deals
src/lib/levels.ts             ← Level curve and titles
src/lib/theme.ts              ← Every color in the app; readability is tested
src/lib/date.ts               ← toUserTz() and pay periods
src/pages/                    ← Home, Setup, SignIn
src/components/               ← Panels, sheets, forms, starfield
tests/                        ← bun test tests
```

---

## 🔧 Commands

```bash
bun run dev          # Frontend + backend in parallel
bun run dev:server   # Backend only (port 3001)
bun run dev:client   # Frontend only (port 5180)
bun run build        # Type check + Vite production build
bun run preview      # Preview production build locally
bun run start        # Start production server
bunx tsc --noEmit    # Type check only — run after every change
```

---

## 🌍 Environment Variables

```
APP_PASSCODE=        # opens the app; never commit the value
BLOB_READ_WRITE_TOKEN= # set by Vercel when the private store is connected
PORT=3001
DATA_DIR=./data      # local only
```

**Do not add Clerk vars. Do not add Railway vars.**

---

## 📐 Coding Standards

### Immutability
```typescript
const updated = { ...deal, amount: newAmount }  // ✅
deal.amount = newAmount                          // ❌
```

### TypeScript
- No `any` — use specific types or `unknown` for untrusted input
- Explicit return types on all exported functions
- `interface` for object shapes, `type` for unions
- No `console.log` in production
- Validate env vars at startup, not at use-time

### File Limits
- Functions: under 50 lines
- Files: 200–400 lines typical, 800 max
- Nesting: max 4 levels — use early returns

### Async
```typescript
// ✅ parallel when independent
const [settings, month] = await Promise.all([fetchSettings(userId), fetchMonth(userId)])
// ❌ sequential when unnecessary
const settings = await fetchSettings(userId)
const month = await fetchMonth(userId)
```

---

## 🔐 Security

- Every action except `sign_in` and `sign_out` requires the session cookie
- Log time and history are set by the server — never taken from the client
- All user inputs validated with Zod at API boundaries
- No secrets, tokens, or stack traces exposed to clients
- No commission amounts or user details in logs
