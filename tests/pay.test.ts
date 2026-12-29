import { describe, expect, test } from "bun:test";
import { balanceDue, explainPay, getTotals, payIfClosed, payStatus, planOn, withPaidTotal, withPlan } from "../src/lib/commission";
import { addDays, lastClosedPeriodEnd, toUserTz } from "../src/lib/date";
import { markPaid, readBackup } from "../src/lib/import-backup";
import { shortReport } from "../src/lib/report";
import { findSensitive } from "../src/lib/sensitive";
import type { Deal, PayPlan, Settings } from "../src/types";

const plan = (over: Partial<PayPlan> = {}): PayPlan => ({
  from: "2026-01-01", type: "front_back_percent", flatAmount: 0, flatBase: 0,
  downPercent: 0, frontendPercent: 25, backendPercent: 5, minimum: 100, ...over,
});
const deal = (over: Partial<Deal> = {}): Deal => ({
  id: "a", rev: 1, kind: "deal", stage: "sold", date: "2026-12-10", label: "JR", stockNumber: "A1", vehicle: "",
  downPayment: 0, frontGross: 1400, backGross: 1000, split: false, expectedOverride: null, payments: [],
  notes: "", loggedAt: "2026-12-10T15:00:00.000Z", history: [], ...over,
});
const settings = (over: Partial<Settings> = {}): Settings => ({
  plans: [plan()], payPeriod: "biweekly", periodStart: "2026-12-07", ...over,
});

describe("what a deal pays", () => {
  test("front and back percent", () => expect(payIfClosed(deal(), [plan()])).toBe(400));
  test("split halves it", () => expect(payIfClosed(deal({ split: true }), [plan()])).toBe(200));
  test("pays the minimum on a thin deal", () =>
    expect(payIfClosed(deal({ frontGross: 100, backGross: 0 }), [plan()])).toBe(100));
  test("a loser deal never pays below zero", () =>
    expect(payIfClosed(deal({ frontGross: -900, backGross: 0 }), [plan({ minimum: 0 })])).toBe(0));
  test("flat", () => expect(payIfClosed(deal(), [plan({ type: "flat", flatAmount: 250 })])).toBe(250));
  test("flat plus down", () =>
    expect(payIfClosed(deal({ downPayment: 2000 }), [plan({ type: "flat_plus_down", flatBase: 100, downPercent: 10 })])).toBe(300));
  test("rounds to the cent", () =>
    expect(payIfClosed(deal({ frontGross: 1234.56, backGross: 0 }), [plan({ frontendPercent: 22.5 })])).toBe(277.78));
  test("an agreed amount wins over the plan", () =>
    expect(payIfClosed(deal({ expectedOverride: 555, split: true }), [plan()])).toBe(555));
});

describe("changing the pay plan", () => {
  const plans = [plan({ from: "2026-12-15", frontendPercent: 20 }), plan()];
  test("older deals keep the plan they were sold under", () => {
    expect(payIfClosed(deal({ date: "2026-12-14" }), plans)).toBe(400);
    expect(payIfClosed(deal({ date: "2026-12-15" }), plans)).toBe(330);
  });
  test("deals before the first plan use the first plan", () =>
    expect(planOn("2020-01-01", plans)?.from).toBe("2026-01-01"));
  test("same start date replaces the plan", () =>
    expect(withPlan(settings(), plan({ frontendPercent: 30 }))).toHaveLength(1));
});

describe("owed, short and paid", () => {
  const pay = (amount: number, date = "2026-12-20") => ({ amount, date });
  test.each([
    ["owed", deal()],
    ["short", deal({ payments: [pay(150)] })],
    ["short", deal({ payments: [pay(0)] })],
    ["paid", deal({ payments: [pay(150), pay(250)] })],
    ["paid", deal({ payments: [pay(450)] })],
    ["skated", deal({ stage: "skated" })],
  ] as const)("%s", (status, d) => expect(payStatus(d, [plan()])).toBe(status));

  test("a penny under is short", () =>
    expect(balanceDue(deal({ payments: [pay(399.99)] }), [plan()])).toBe(0.01));

  test("totals keep the four numbers apart", () => {
    const deals = [
      deal(), deal({ id: "b", payments: [pay(150)] }), deal({ id: "c", payments: [pay(400, "2026-11-20")] }),
      deal({ id: "d", stage: "working" }), deal({ id: "e", stage: "lost" }), deal({ id: "f", stage: "skated" }),
    ];
    expect(getTotals(deals, [plan()], "2026-12-29")).toEqual({ paidThisMonth: 150, owed: 400, short: 250, couldMake: 400 });
  });

  test("the report shows the math", () => {
    const text = shortReport([deal({ payments: [pay(150)] }), deal({ id: "b" })], [plan()], "2026-12-29");
    expect(text).toContain("Should be $400: 25% of $1,400 front + 5% of $1,000 back");
    expect(text).toContain("Total short: $250");
  });
  test("explains a minimum", () =>
    expect(explainPay(deal({ frontGross: 40, backGross: 0, split: true }), [plan()])).toBe("$100 minimum, split in half"));
});

describe("nothing hides a shortage", () => {
  const blank = deal({ frontGross: 0, backGross: 0 });
  test("a sold deal with no gross is never paid, even at the minimum", () => {
    expect(payStatus({ ...blank, payments: [{ amount: 100, date: "2026-12-20" }] }, [plan()])).toBe("blank");
    expect(payIfClosed(blank, [plan()])).toBe(0);
    expect(explainPay(blank, [plan()])).toBe("Add the front or back gross");
  });
  test("a true zero-gross deal can be entered as an agreed amount", () =>
    expect(payStatus({ ...blank, expectedOverride: 100 }, [plan()])).toBe("owed"));
  test("flat plans never need a gross", () =>
    expect(payStatus(blank, [plan({ type: "flat", flatAmount: 200 })])).toBe("owed"));
  test("working deals are priced on today's plan", () => {
    const plans = [plan(), plan({ from: "2026-12-15", frontendPercent: 20 })];
    expect(getTotals([deal({ stage: "working" })], plans, "2026-12-29").couldMake).toBe(330);
  });
});

describe("correcting what was paid", () => {
  const paid = [{ amount: 200, date: "2026-11-05" }, { amount: 150, date: "2026-11-20" }];
  test("an increase adds only the difference today", () =>
    expect(withPaidTotal(paid, 400, "2026-12-29")).toEqual([...paid, { amount: 50, date: "2026-12-29" }]));
  test("a decrease comes off the latest payment and keeps the dates", () =>
    expect(withPaidTotal(paid, 100.5, "2026-12-29")).toEqual([{ amount: 100.5, date: "2026-11-05" }, { amount: 0, date: "2026-11-20" }]));
  test("a first entry of zero means missing from the check", () =>
    expect(withPaidTotal([], 0, "2026-12-29")).toEqual([{ amount: 0, date: "2026-12-29" }]));
});

describe("dates", () => {
  test("uses the day where the rep is", () => {
    const lateNight = new Date("2026-12-30T04:30:00Z");
    expect(toUserTz(lateNight, "America/Chicago")).toBe("2026-12-29");
    expect(toUserTz(lateNight, "UTC")).toBe("2026-12-30");
  });
  test("crosses daylight saving and leap days", () => {
    expect(addDays("2026-03-07", 2)).toBe("2026-03-09");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  test.each([
    ["biweekly", "2026-12-29", "2026-12-20"],
    ["biweekly", "2026-12-21", "2026-12-20"],
    ["biweekly", "2026-12-20", "2026-12-06"],
    ["weekly", "2026-12-29", "2026-12-27"],
    ["semimonthly", "2026-12-16", "2026-12-15"],
    ["semimonthly", "2026-12-15", "2026-11-30"],
    ["monthly", "2027-01-01", "2026-12-31"],
  ] as const)("%s on %s last closed %s", (payPeriod, today, end) =>
    expect(lastClosedPeriodEnd(settings({ payPeriod }), today)).toBe(end));
});

describe("sensitive numbers", () => {
  test.each(["123-45-6789", "ssn 123 45 6789", "4111 1111 1111 1111", "4111111111111111"])("blocks %s", (t) =>
    expect(findSensitive(t)).not.toBeNull());
  test.each(["Stock A12345", "555-867-5309", "VIN 1HGCM82633A004352", "2021 Camry $24,500", "1234567890123456"])("allows %s", (t) =>
    expect(findSensitive(t)).toBeNull());
});

describe("old backups", () => {
  const old = JSON.stringify({
    months: { "2026-05": { sales: [{ id: "x", date: "2026-05-02", customer: "Sam", year: "2021", make: "Kia", downPayment: 500, frontGross: 1000, backGross: 0, split: false, notes: "" }] } },
    bonuses: [{ id: "y", date: "2026-05-09", amount: 200, label: "Spiff" }],
  });
  test("reads sales and bonuses", () => {
    const { deals, isOld } = readBackup(old);
    expect(isOld).toBe(true);
    expect(deals.map((d) => [d.label, d.vehicle, d.kind])).toEqual([["Sam", "2021 Kia", "deal"], ["Spiff", "", "extra"]]);
    expect(markPaid(deals, [plan()]).map((d) => d.payments[0]?.amount)).toEqual([250, 200]);
  });
  test("settled old deals stay settled when the plan is fixed later", () => {
    const [settled] = markPaid(readBackup(old).deals, [plan()]);
    expect(payStatus(settled!, [plan({ frontendPercent: 40 })])).toBe("paid");
  });
  test("a current backup brings its pay plans", () => {
    const file = readBackup(JSON.stringify({ version: 1, deals: [deal()], settings: settings() }));
    expect(file.settings?.plans).toHaveLength(1);
    expect(file.deals[0]).not.toHaveProperty("history");
  });
  test("rejects a file with nothing in it", () => expect(() => readBackup("{}")).toThrow());
});
