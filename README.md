# Sales Quest

A pay tracker for a car salesperson. Four numbers: paid, owed, short, and what you could still make.

- **Check my pay** compares a commission check with what your deals should have paid, and finds the gap.
- **Short pay report** shows the math on every deal that was cut.
- **Record** keeps a server-stamped time for when you first logged a customer.

## Run it

```bash
bun install
cp .env.example .env   # then set APP_PASSCODE
bun run dev            # page on 5180, API on 3001
bun test tests
```

## How it is built

React and Vite, with a small Hono API on Vercel. Everything is one JSON file in a private Vercel Blob store, plus a daily copy kept for 30 days. No accounts, no trackers, no other services.

This repository is public. Never commit a passcode or a real ledger.
