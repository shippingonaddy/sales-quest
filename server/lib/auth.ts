import type { Context, Next } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

// ─── One passcode, one user ───────────────────────────────────────────────────
// APP_PASSCODE lives in the environment only. It is never sent to the browser,
// logged, or hinted at. Changing it signs every device out.

const COOKIE = "sq_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const encoder = new TextEncoder();

function passcode(): string {
  const value = process.env.APP_PASSCODE;
  if (!value) throw new Error("APP_PASSCODE is not set");
  return value;
}

async function sign(message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(`sales-quest:${passcode()}`),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares every character, so timing does not reveal how much matched. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

export async function passcodeMatches(attempt: string): Promise<boolean> {
  const [given, expected] = await Promise.all([sign(`try:${attempt}`), sign(`try:${passcode()}`)]);
  return sameText(given, expected);
}

export async function startSession(c: Context): Promise<void> {
  const expires = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  setCookie(c, COOKIE, `${expires}.${await sign(`session:${expires}`)}`, {
    httpOnly: true,
    sameSite: "Strict",
    secure: new URL(c.req.url).protocol === "https:",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export function endSession(c: Context): void { deleteCookie(c, COOKIE, { path: "/" }); }

export async function hasSession(c: Context): Promise<boolean> {
  const [expires, signature] = (getCookie(c, COOKIE) ?? "").split(".");
  if (!expires || !signature || !(Number(expires) > Date.now() / 1000)) return false;
  return sameText(signature, await sign(`session:${expires}`));
}

export async function requireSession(c: Context, next: Next): Promise<Response | void> {
  if (!(await hasSession(c))) return c.json({ success: false, error: "Sign in first" }, 401);
  await next();
}

// ─── Guess limit ──────────────────────────────────────────────────────────────
// Held in memory per server instance: it slows guessing, it is not a hard wall.

const MAX_MISSES = 8;
const WINDOW_MS = 15 * 60 * 1000;
const misses = new Map<string, { count: number; until: number }>();

export function callerKey(c: Context): string {
  return c.req.header("x-real-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}

export function isLockedOut(key: string): boolean {
  const entry = misses.get(key);
  return !!entry && entry.until > Date.now() && entry.count >= MAX_MISSES;
}

export function recordMiss(key: string): void {
  const entry = misses.get(key);
  const live = entry && entry.until > Date.now() ? entry : { count: 0, until: Date.now() + WINDOW_MS };
  misses.set(key, { ...live, count: live.count + 1 });
}

export function clearMisses(key: string): void { misses.delete(key); }
