import { describe, expect, test } from "bun:test";
import { getProgress, getStats, getStreak, getWeek, getWin } from "../src/lib/progress";
import { getLevelTitle, levelFor, xpToReach } from "../src/lib/levels";
import { weekday, weekStart } from "../src/lib/date";
import type { Deal, PayPlan } from "../src/types";

const plans: PayPlan[] = [{
  from: "2000-01-01", type: "flat_plus_down", flatAmount: 0, flatBase: 100, downPercent: 10,
  frontendPercent: 0, backendPercent: 0, minimum: 0,
}];
const deal = (over: Partial<Deal> = {}): Deal => ({
  id: crypto.randomUUID(), rev: 1, kind: "deal", stage: "sold", date: "2026-12-10", label: "JR", stockNumber: "", vehicle: "",
  downPayment: 0, frontGross: 0, backGross: 0, split: false, expectedOverride: null, payments: [],
  notes: "", loggedAt: "2026-12-10T15:00:00.000Z", history: [], ...over,
});
const soldOn = (...days: string[]): Deal[] => days.map((date) => deal({ date }));
// December 2026: the 7th, 14th, 21st and 28th are Mondays.
const TODAY = "2026-12-30";

describe("weeks", () => {
  test("knows the day of the week", () => {
    expect(weekday("2026-12-30")).toBe(3);
    expect(weekday("2026-12-27")).toBe(0);
    expect(weekday("1969-12-28")).toBe(0);
  });
  test("weeks start on Monday", () => {
    expect(weekStart("2026-12-27")).toBe("2026-12-21");
    expect(weekStart("2026-12-28")).toBe("2026-12-28");
  });
});

describe("the four numbers", () => {
  test("counts sold deals by month, and all time", () => {
    const deals = [
      deal({ date: "2026-12-02", downPayment: 2500 }), deal({ date: "2026-11-02" }),
      deal({ stage: "working", date: "2026-12-05" }), deal({ stage: "lost", date: "2026-12-05" }), deal({ stage: "skated", date: "2026-12-05" }),
    ];
    expect(getStats(deals, plans, TODAY)).toEqual({ salesMonth: 1, salesAll: 2, payMonth: 350, payAll: 450 });
  });
  test("a bonus adds money but is not a sale", () => {
    const deals = [deal(), deal({ kind: "extra", expectedOverride: 200 })];
    expect(getStats(deals, plans, TODAY)).toEqual({ salesMonth: 1, salesAll: 1, payMonth: 300, payAll: 300 });
  });
  test("adds up to the cent", () => {
    const deals = Array.from({ length: 3 }, () => deal({ expectedOverride: 0.1 }));
    expect(getStats(deals, plans, TODAY).payAll).toBe(0.3);
  });
});

describe("streak", () => {
  test("nothing sold is zero", () => expect(getStreak([], TODAY)).toEqual({ current: 0, best: 0, bonusDays: 0, soldToday: false }));
  test("Sunday and Wednesday never break it", () =>
    expect(getStreak(["2026-12-26", "2026-12-28", "2026-12-29"], TODAY).current).toBe(3));
  test("one missed day a week is forgiven", () =>
    expect(getStreak(["2026-12-21", "2026-12-24"], "2026-12-24").current).toBe(2));
  test("a second missed day that week ends it", () =>
    expect(getStreak(["2026-12-21", "2026-12-25"], "2026-12-25").current).toBe(1));
  test("today is not a miss until it is over", () => {
    expect(getStreak(["2026-12-28"], "2026-12-29")).toMatchObject({ current: 1, soldToday: false });
  });
  test("two sales in one day count once", () =>
    expect(getStreak(["2026-12-28", "2026-12-28"], "2026-12-28").current).toBe(1));
  test("dates ahead of today are ignored", () => expect(getStreak(["2027-01-04"], TODAY).current).toBe(0));
  test("remembers the best run after it ends", () =>
    expect(getStreak(["2026-12-07", "2026-12-08", "2026-12-10"], TODAY)).toMatchObject({ current: 0, best: 3, bonusDays: 2 }));
  test("a typo in a date cannot hang the page", () => expect(getStreak(["0001-01-01"], TODAY).current).toBe(0));
  test("logging an older sale never shortens it", () => {
    expect(getStreak(["2026-12-11", "2026-12-14"], "2026-12-14").current).toBe(2);
    expect(getStreak(["2026-12-07", "2026-12-11", "2026-12-14"], "2026-12-14").current).toBe(2);
  });
  test("marks each day of the week", () =>
    expect(getWeek(["2026-12-28"], "2026-12-29").map((d) => d.mark)).toEqual(["sold", "today", "rest", "ahead", "ahead", "ahead", "rest"]));
});

describe("levels", () => {
  test("2,450 XP is level 7, as on the landing page", () => expect(levelFor(2450)).toBe(7));
  test("each level starts exactly where it says", () => {
    for (let level = 1; level < 60; level++) {
      expect(levelFor(xpToReach(level))).toBe(level);
      expect(levelFor(xpToReach(level + 1) - 1)).toBe(level);
    }
  });
  test("titles run out into Galactic", () => {
    expect(getLevelTitle(1)).toBe("Recruit");
    expect(getLevelTitle(15)).toBe("Mythic");
    expect(getLevelTitle(16)).toBe("Galactic");
  });
});

describe("XP", () => {
  test("full deals pay 50, splits 25, plus the First Deal badge", () => {
    expect(getProgress([deal()], TODAY).xp).toBe(100);
    expect(getProgress([deal({ split: true })], TODAY).xp).toBe(75);
  });
  test("deals still open and bonuses earn none", () =>
    expect(getProgress([deal({ stage: "working" }), deal({ kind: "extra", expectedOverride: 50 })], TODAY).xp).toBe(0));
  test("a broken streak never takes XP back", () => {
    const deals = soldOn("2026-12-07", "2026-12-08", "2026-12-10");
    expect(getProgress(deals, "2026-12-10").streak.current).toBe(3);
    expect(getProgress(deals, TODAY).streak.current).toBe(0);
    expect(getProgress(deals, TODAY).xp).toBe(getProgress(deals, "2026-12-10").xp);
  });
  test("badges show how close you are", () => {
    const five = getProgress(soldOn("2026-12-07", "2026-12-07", "2026-12-07"), TODAY).badges.find((b) => b.id === "deals_5");
    expect(five).toMatchObject({ have: 3, goal: 5, earned: false });
  });
  test("themes open with levels", () => {
    expect(getProgress([], TODAY).themes).toEqual(["nebula", "calm", "daylight"]);
    expect(getProgress(Array.from({ length: 5 }, () => deal()), TODAY).themes).toContain("ember");
  });
});

describe("a win", () => {
  test("reports the pay, XP, level and badge a sale earned", () => {
    const sale = deal({ downPayment: 2500, date: TODAY });
    expect(getWin([], [sale], plans, TODAY)).toMatchObject({
      xp: 100, pay: 350, levelUp: { level: 2, title: "Cadet" }, badges: [{ id: "first_deal" }], streak: 1,
    });
  });
  test("closing a deal you were working counts", () => {
    const open = deal({ stage: "working" });
    expect(getWin([open], [{ ...open, stage: "sold" }], plans, TODAY)?.xp).toBe(100);
  });
  test("one more sale always earns its XP, whatever day it was", () => {
    // A small repeatable generator, so a failure can be run again.
    let seed = 7;
    const next = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let round = 0; round < 1500; round++) {
      const days = Array.from({ length: 28 }, (_, i) => `2026-12-${String(i + 1).padStart(2, "0")}`);
      const before = days.filter(() => next() < 0.55).map((date) => deal({ date }));
      const added = deal({ date: days[Math.floor(next() * days.length)]! });
      const [was, now] = [getProgress(before, "2026-12-28"), getProgress([...before, added], "2026-12-28")];
      expect(now.xp - was.xp).toBeGreaterThanOrEqual(50);
      expect(now.streak.current).toBeGreaterThanOrEqual(was.streak.current);
    }
  });
  test("editing a sold deal, or logging an open one, does not", () => {
    const sale = deal();
    expect(getWin([sale], [{ ...sale, notes: "x" }], plans, TODAY)).toBeNull();
    expect(getWin([], [deal({ stage: "working" })], plans, TODAY)).toBeNull();
  });
});
