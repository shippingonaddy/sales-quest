# SESSION.md — Current Build State
# Overwrite at END of every session. Read at START of every session.

## Last Updated
2026-12-30 — Brought the game back. The four-square home from the day before is gone.

## What the app is now
A gamified pay tracker for salespeople with ADHD, in the original look: space, glowing panels, level bar.

- **Home shows only**: commission this month, commission all time, sales this month, sales all time, streak, and level with XP. The owner chose this list. Do not add numbers to it.
- **Log a sale**: customer, down payment, full or split. Everything else is under More details.
- **XP**: full deal 50, split 25, each day added to a streak 25, plus badges. Level n takes n x 100 XP, so 2,450 XP is level 7 as on the landing page.
- **Streak**: days with a sale. Sundays and Wednesdays rest, one missed day a week is forgiven, today is never a miss. A broken streak never takes XP back.
- **Nothing in the game is stored.** It is worked out from the deals, so it can't disagree with them.
- **Themes**: Nebula, Calm and Daylight are open. Ember (level 3), Cash (5), Arcade (7), Gold (10) unlock. Locked ones can be tried on. The choice is saved with the settings.
- **Motion is the reward**: the stars hold still and go to warp only when a sale closes. Calm turns off stars and glow. Reduced motion is respected.
- **Still here, out of the way**: Check your pay, the short pay report (a strip that shows only when money is missing), and the dated record on each deal.

## Decisions (owner, 2026-12-29)
- Vercel only. Do not bring back Supabase, PostHog or any outside service.
- No accounts for now. One passcode, no hints anywhere in the app.
- The GitHub repo is PUBLIC. The passcode lives in `APP_PASSCODE` only, never in code, docs or tests.

## Live
- `app.salesquest.live`, project `sales-quest-app-ci4d`. `salesquest.live` is the separate landing page.
- Private Blob store `sales-quest-ledger` is connected to `sales-quest-app-ci4d` (sets `BLOB_READ_WRITE_TOKEN`).
- Live records: `sales-quest/`. Previews save in `sales-quest-preview/`, so testing never touches real pay.
- `APP_PASSCODE` must be set for Production and Preview. The owner types it into Vercel himself.
- The old live site used Supabase, whose host no longer exists, so nobody could sign in to it.
- Later: remove the dead env vars (Supabase, PostHog, Neon/Postgres).

Checked against the real store on 2026-12-29: first save, repeat saves, simultaneous saves, 66 deals, backup, delete everything. That run found the version-tag bug now in SOLVED.md.

## Rules the code review added (2026-12-29)
- Each deal has a `rev`. A save from an old copy is refused, so a stale phone can't erase a payment or bring back a deleted deal.
- A sold deal with no gross is "blank": never Paid, and called out in Check your pay. A true zero-gross deal uses Different pay agreed.
- A new plan must start after the latest one. Remove a plan in Settings to go back.
- Sheets stay open while saving, so a failed save is always seen.
- Saving a theme sends only the theme (`save_theme`). Sending all settings from a stale phone would bring back an old pay plan.
- Logging an older sale can never shorten a streak or cost XP. `tests/progress.test.ts` checks 1,500 random histories.
- Old backups carry `commissionSnapshot`. It is ignored on purpose (owner retired it in `db0ea6f`); the import says pay is filled in from the current plan.

## Checks
`bunx tsc --noEmit`, `bun test tests`, `bunx vite build`. Local: `bun run dev` (page on 5180, API on 3001, data in `./data`).

## Known limits
- The guess limit on the passcode is per server instance, in memory. A Vercel Firewall rate rule on `action=sign_in` would make it firm.
- Signing out clears the cookie on that device only. Changing `APP_PASSCODE` signs out every device.
- Frame-blocking and other response headers need `vercel.json`, which is locked. The content policy ships as a meta tag instead.
- `railway.toml` is unused. Kept because deleting needs the owner's OK.
- Theme locks are only enforced in the browser. They are a game, not a paywall.
- The main checkout has an uncommitted sign-in redesign in `src/App.tsx`. It is for the old login and will conflict.
