# SESSION.md — Current Build State
# Overwrite at END of every session. Read at START of every session.

## Last Updated
2026-12-29 — Rebuilt as a simple pay tracker. Supabase, magic links, PostHog, XP and badges are gone.

## What the app is now
One salesperson, one passcode. It answers four questions: what was paid, what is owed, what came up short, and what could still be made.

- **Four-square home**: Paid (this month), Owed (sold, no payment yet), Short (paid less than it should be), Could make (still working).
- **Check my pay**: type the commission on the check. It says what the check should be, and will not save while a shortage is unexplained.
- **Short pay report**: copy or print, with the math on every deal.
- **Record**: the server stamps when a customer was first logged and every change after. Log people while still working them.
- **Pay plans have start dates**: a new plan never refigures older deals. "Fixing a mistake" does, on purpose.

## Decisions (owner, 2026-12-29)
- Vercel only. Do not bring back Supabase, PostHog or any outside service.
- No accounts for now. One passcode, no hints anywhere in the app.
- The GitHub repo is PUBLIC. The passcode lives in `APP_PASSCODE` only, never in code, docs or tests.

## Not live yet
Production still runs the old version, and its Supabase host no longer exists in DNS, so nobody can sign in to it. To go live:
1. Create a PRIVATE Blob store and connect it to the `sales-quest-app-ci4d` project (sets `BLOB_STORE_ID`).
2. Set `APP_PASSCODE` for Production and Preview.
3. Deploy to a preview, sign in, save TWICE in a row, reload, then check that `sales-quest/ledger.json` and a file in `sales-quest/backups/` exist. The second save proves the ETag from `get()` works with `ifMatch`. If it says "Another device was saving", that is the place to look.
4. Remove the dead env vars: Supabase, PostHog, Neon/Postgres.

The Blob store code passes type checks but has only been run against the local file store. Step 3 is its first real test.

## Rules the code review added (2026-12-29)
- Each deal has a `rev`. A save from an old copy is refused, so a stale phone can't erase a payment or bring back a deleted deal.
- A sold deal with no gross is "blank": never Paid, and called out in Check my pay. A true zero-gross deal uses Agreed pay.
- A new plan must start after the latest one. Remove a plan in Settings to go back.
- Sheets stay open while saving, so a failed save is always seen.
- Old backups carry `commissionSnapshot`. It is ignored on purpose (owner retired it in `db0ea6f`); the import says pay is filled in from the current plan.

## Checks
`bunx tsc --noEmit`, `bun test tests`, `bunx vite build`. Local: `bun run dev` (page on 5180, API on 3001, data in `./data`).

## Known limits
- The guess limit on the passcode is per server instance, in memory. A Vercel Firewall rate rule on `action=sign_in` would make it firm.
- Signing out clears the cookie on that device only. Changing `APP_PASSCODE` signs out every device.
- Frame-blocking and other response headers need `vercel.json`, which is locked. The content policy ships as a meta tag instead.
- `src/components/Background.tsx`, `src/lib/theme.ts`, `src/lib/levels.ts` and `railway.toml` are unused. Kept because deleting needs the owner's OK.
- The main checkout has an uncommitted sign-in redesign in `src/App.tsx`. It is for the old login and will conflict.
