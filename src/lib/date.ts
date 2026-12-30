// ─── Dates ────────────────────────────────────────────────────────────────────
// Every date in the app is a plain "YYYY-MM-DD" day. toUserTz() is the one place
// a moment in time becomes a day; everything else is day arithmetic in UTC, so
// daylight saving and travel never move a deal.

import type { Settings } from "../types";

const DAY_MS = 86_400_000;

export function toUserTz(moment: Date = new Date(), timeZone?: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(moment);
  const pick = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

const toMs = (day: string): number => Date.parse(`${day}T00:00:00Z`);

export const addDays = (day: string, count: number): string =>
  new Date(toMs(day) + count * DAY_MS).toISOString().slice(0, 10);

export const daysBetween = (from: string, to: string): number =>
  Math.round((toMs(to) - toMs(from)) / DAY_MS);

/** Sunday is 0. Day zero of the count, 1 January 1970, was a Thursday. */
export const weekday = (day: string): number => (Math.round(toMs(day) / DAY_MS) % 7 + 11) % 7;

/** The Monday that starts this day's week. */
export const weekStart = (day: string): string => addDays(day, -((weekday(day) + 6) % 7));

const formatter = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat =>
  new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });

const shortDay = formatter({ month: "short", day: "numeric" });
const longDay = formatter({ month: "short", day: "numeric", year: "numeric" });
const monthName = formatter({ month: "long" });
const monthYear = formatter({ month: "long", year: "numeric" });

export const formatDay = (day: string, today: string): string =>
  (day.slice(0, 4) === today.slice(0, 4) ? shortDay : longDay).format(toMs(day));

export const formatMonth = (month: string, today: string): string =>
  (month.slice(0, 4) === today.slice(0, 4) ? monthName : monthYear).format(toMs(`${month.slice(0, 7)}-01`));

export function formatRecentDay(day: string, today: string): string {
  if (day === today) return "Today";
  return day === addDays(today, -1) ? "Yesterday" : formatDay(day, today);
}

export const formatMoment = (iso: string): string =>
  new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

/** The last day of the most recent pay period that has already ended. */
export function lastClosedPeriodEnd(settings: Settings, today: string): string {
  const monthStart = `${today.slice(0, 7)}-01`;
  if (settings.payPeriod === "monthly") return addDays(monthStart, -1);
  if (settings.payPeriod === "semimonthly") {
    return Number(today.slice(8)) >= 16 ? `${today.slice(0, 7)}-15` : addDays(monthStart, -1);
  }
  const length = settings.payPeriod === "weekly" ? 7 : 14;
  const periods = Math.floor(daysBetween(settings.periodStart, today) / length);
  return addDays(settings.periodStart, periods * length - 1);
}
