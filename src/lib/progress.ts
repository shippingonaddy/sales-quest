// ─── Progress ─────────────────────────────────────────────────────────────────
// XP, streaks and badges are worked out from the deals every time. Nothing is
// stored, so the game can never disagree with the record.

import type { Deal, PayPlan, ThemeId } from "../types";
import { payIfClosed } from "./commission";
import { addDays, weekday, weekStart } from "./date";
import { getLevelTitle, levelFor, xpToReach } from "./levels";
import { THEMES } from "./theme";

const SALE_XP = 50;
const SPLIT_XP = 25;
const STREAK_XP = 25;
const REST_DAYS = [0, 3];
const LONGEST_LOOKBACK = 3650;

export const isSale = (deal: Pick<Deal, "kind" | "stage">): boolean => deal.kind === "deal" && deal.stage === "sold";
export const saleXp = (split: boolean): number => (split ? SPLIT_XP : SALE_XP);
export const isRestDay = (day: string): boolean => REST_DAYS.includes(weekday(day));

// ─── The four numbers ─────────────────────────────────────────────────────────

export interface Stats { salesMonth: number; salesAll: number; payMonth: number; payAll: number; }

export function getStats(deals: Deal[], plans: PayPlan[], today: string): Stats {
  const month = today.slice(0, 7);
  const sold = deals.filter((deal) => deal.stage === "sold");
  const thisMonth = sold.filter((deal) => deal.date.startsWith(month));
  const pay = (list: Deal[]): number => list.reduce((sum, deal) => sum + Math.round(payIfClosed(deal, plans) * 100), 0) / 100;
  return {
    salesMonth: thisMonth.filter(isSale).length, salesAll: sold.filter(isSale).length,
    payMonth: pay(thisMonth), payAll: pay(sold),
  };
}

// ─── Streak ───────────────────────────────────────────────────────────────────

export interface Streak { current: number; best: number; bonusDays: number; soldToday: boolean; }

/**
 * Counts days with a sale. Sundays and Wednesdays never break it, today never
 * counts against you, and one missed day a week is forgiven. A second miss ends
 * the run but keeps the sales made since the first, so logging an older sale
 * can never shorten a streak.
 */
export function getStreak(saleDates: string[], today: string): Streak {
  const days = new Set(saleDates.filter((day) => day <= today));
  const oldest = addDays(today, -LONGEST_LOOKBACK);
  const first = [...days].filter((day) => day >= oldest).sort()[0];
  let current = 0, sinceMiss = 0, best = 0, bonusDays = 0, missedWeek = "";
  for (let day = first ?? addDays(today, 1); day <= today; day = addDays(day, 1)) {
    if (days.has(day)) {
      current += 1;
      sinceMiss += 1;
      best = Math.max(best, current);
      if (current > 1) bonusDays += 1;
    } else if (current > 0 && day !== today && !isRestDay(day)) {
      if (weekStart(day) === missedWeek) current = sinceMiss;
      missedWeek = weekStart(day);
      sinceMiss = 0;
    }
  }
  return { current, best, bonusDays, soldToday: days.has(today) };
}

export type DayMark = "sold" | "rest" | "today" | "open" | "ahead";
export interface WeekDay { day: string; mark: DayMark; }

/** Monday to Sunday of this week, for the dots on the streak panel. */
export function getWeek(saleDates: string[], today: string): WeekDay[] {
  const days = new Set(saleDates);
  const markFor = (day: string): DayMark => {
    if (days.has(day)) return "sold";
    if (isRestDay(day)) return "rest";
    if (day === today) return "today";
    return day < today ? "open" : "ahead";
  };
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart(today), index)).map((day) => ({ day, mark: markFor(day) }));
}

// ─── Badges ───────────────────────────────────────────────────────────────────

export interface Badge { id: string; name: string; kind: "sales" | "streak" | "month"; goal: number; xp: number; }
export interface BadgeState extends Badge { have: number; earned: boolean; }

export const BADGES: Badge[] = [
  { id: "first_deal", name: "First Deal", kind: "sales", goal: 1, xp: 50 },
  { id: "streak_3", name: "3-Day Run", kind: "streak", goal: 3, xp: 75 },
  { id: "deals_5", name: "High Five", kind: "sales", goal: 5, xp: 100 },
  { id: "streak_7", name: "7-Day Run", kind: "streak", goal: 7, xp: 150 },
  { id: "deals_10", name: "10-Deal Club", kind: "sales", goal: 10, xp: 200 },
  { id: "month_10", name: "Ten in a Month", kind: "month", goal: 10, xp: 250 },
  { id: "deals_25", name: "25 Strong", kind: "sales", goal: 25, xp: 500 },
  { id: "deals_50", name: "Fifty Up", kind: "sales", goal: 50, xp: 750 },
  { id: "deals_100", name: "Hundred Club", kind: "sales", goal: 100, xp: 1000 },
];

function bestMonth(dates: string[]): number {
  const counts = dates.reduce<Record<string, number>>((all, day) => ({ ...all, [day.slice(0, 7)]: (all[day.slice(0, 7)] ?? 0) + 1 }), {});
  return Math.max(0, ...Object.values(counts));
}

// ─── Level ────────────────────────────────────────────────────────────────────

export interface Progress {
  xp: number; level: number; title: string;
  /** XP into this level, and the size of the level. */
  into: number; size: number;
  streak: Streak; week: WeekDay[]; badges: BadgeState[]; themes: ThemeId[];
}

export const themesAt = (level: number): ThemeId[] => THEMES.filter((theme) => theme.level <= level).map((theme) => theme.id);

export function getProgress(deals: Deal[], today: string): Progress {
  const sales = deals.filter(isSale);
  const dates = sales.map((deal) => deal.date);
  const streak = getStreak(dates, today);
  const have = { sales: sales.length, streak: streak.best, month: bestMonth(dates) };
  const badges = BADGES.map((badge) => ({ ...badge, have: Math.min(have[badge.kind], badge.goal), earned: have[badge.kind] >= badge.goal }));
  const xp = sales.reduce((sum, deal) => sum + saleXp(deal.split), 0)
    + streak.bonusDays * STREAK_XP
    + badges.reduce((sum, badge) => sum + (badge.earned ? badge.xp : 0), 0);
  const level = levelFor(xp);
  return {
    xp, level, title: getLevelTitle(level), into: xp - xpToReach(level), size: xpToReach(level + 1) - xpToReach(level),
    streak, week: getWeek(dates, today), badges, themes: themesAt(level),
  };
}

// ─── A win ────────────────────────────────────────────────────────────────────

export interface Win { xp: number; pay: number; levelUp: { level: number; title: string } | null; badges: BadgeState[]; themes: ThemeId[]; streak: number; }

/** What a save just earned, or null when no sale was closed. */
export function getWin(before: Deal[], after: Deal[], plans: PayPlan[], today: string): Win | null {
  const already = new Set(before.filter(isSale).map((deal) => deal.id));
  const closed = after.filter((deal) => isSale(deal) && !already.has(deal.id));
  if (closed.length === 0) return null;
  const [was, now] = [getProgress(before, today), getProgress(after, today)];
  return {
    xp: now.xp - was.xp,
    pay: closed.reduce((sum, deal) => sum + Math.round(payIfClosed(deal, plans) * 100), 0) / 100,
    levelUp: now.level > was.level ? { level: now.level, title: now.title } : null,
    badges: now.badges.filter((badge, index) => badge.earned && !was.badges[index]?.earned),
    themes: now.themes.filter((theme) => !was.themes.includes(theme)),
    streak: now.streak.current,
  };
}
