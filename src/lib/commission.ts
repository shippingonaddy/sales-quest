// ─── Pay engine ───────────────────────────────────────────────────────────────
// Pure logic. Works in whole cents so a statement always adds up to the penny.

import type { Deal, DealInput, PayPlan, Payment, Settings } from "../types";
import { formatMoney } from "./format";

/** "blank" is a sold deal with no gross entered, so nobody can say what it pays. */
export type PayStatus = "working" | "blank" | "owed" | "short" | "paid" | "lost" | "skated";

export interface Totals {
  paidThisMonth: number;
  owed: number;
  short: number;
  couldMake: number;
}

type Payable = Omit<DealInput, "id">;

const cents = (dollars: number): number => Math.round(dollars * 100);
const dollars = (amount: number): number => amount / 100;
const sumCents = (values: number[]): number => values.reduce((total, v) => total + cents(v), 0);

/** The plan in force on a day, so a new plan never rewrites older deals. */
export function planOn(day: string, plans: PayPlan[]): PayPlan | null {
  const ordered = [...plans].sort((a, b) => a.from.localeCompare(b.from));
  return [...ordered].reverse().find((plan) => plan.from <= day) ?? ordered[0] ?? null;
}

function planCents(deal: Payable, plan: PayPlan): number {
  if (plan.type === "flat") return cents(plan.flatAmount);
  const raw = plan.type === "flat_plus_down"
    ? cents(plan.flatBase) + (cents(deal.downPayment) * plan.downPercent) / 100
    : (cents(deal.frontGross) * plan.frontendPercent + cents(deal.backGross) * plan.backendPercent) / 100;
  return Math.max(raw, cents(plan.minimum), 0);
}

/** A real zero-gross deal is entered as an agreed amount, so blank never passes as $0. */
export function needsNumbers(deal: Payable, plans: PayPlan[]): boolean {
  return deal.kind === "deal" && deal.expectedOverride === null
    && deal.frontGross === 0 && deal.backGross === 0
    && planOn(deal.date, plans)?.type === "front_back_percent";
}

/** A deal still being worked would close today, on today's plan. */
export const ifClosedToday = <T extends Payable>(deal: T, today: string): T =>
  (deal.stage === "working" && deal.date < today ? { ...deal, date: today } : deal);

/** What the deal pays if it closes, whatever stage it is in now. */
export function payIfClosed(deal: Payable, plans: PayPlan[]): number {
  if (deal.expectedOverride !== null) return deal.expectedOverride;
  const plan = planOn(deal.date, plans);
  if (!plan || deal.kind === "extra" || needsNumbers(deal, plans)) return 0;
  // Tiny nudge so 0.5 cents always rounds up, not down, after percent math.
  return dollars(Math.round(planCents(deal, plan) / (deal.split ? 2 : 1) + 1e-6));
}

export const paidSoFar = (deal: Payable): number => dollars(sumCents(deal.payments.map((p) => p.amount)));

export function payStatus(deal: Payable, plans: PayPlan[]): PayStatus {
  if (deal.stage !== "sold") return deal.stage;
  if (needsNumbers(deal, plans)) return "blank";
  if (deal.payments.length === 0) return "owed";
  return cents(paidSoFar(deal)) < cents(payIfClosed(deal, plans)) ? "short" : "paid";
}

/** Still due on a sold deal. Zero for every other stage. */
export function balanceDue(deal: Payable, plans: PayPlan[]): number {
  if (deal.stage !== "sold") return 0;
  return dollars(Math.max(0, cents(payIfClosed(deal, plans)) - cents(paidSoFar(deal))));
}

export function getTotals(deals: Deal[], plans: PayPlan[], today: string): Totals {
  const month = today.slice(0, 7);
  const dueWhen = (status: PayStatus): number => dollars(sumCents(
    deals.filter((d) => payStatus(d, plans) === status).map((d) => balanceDue(d, plans)),
  ));
  return {
    paidThisMonth: dollars(sumCents(
      deals.flatMap((d) => d.payments).filter((p) => p.date.startsWith(month)).map((p) => p.amount),
    )),
    owed: dueWhen("owed"),
    short: dueWhen("short"),
    couldMake: dollars(sumCents(
      deals.filter((d) => d.stage === "working").map((d) => payIfClosed(ifClosedToday(d, today), plans)),
    )),
  };
}

/** Says how the number was reached, in words a manager can check. */
export function explainPay(deal: Payable, plans: PayPlan[]): string {
  if (deal.kind === "extra") return "Bonus";
  if (deal.expectedOverride !== null) return "Agreed amount";
  const plan = planOn(deal.date, plans);
  if (!plan) return "No pay plan yet";
  if (needsNumbers(deal, plans)) return "Add the front or back gross";
  const split = deal.split ? ", split in half" : "";
  if (plan.type === "flat") return `${formatMoney(plan.flatAmount)} flat${split}`;
  const usesMinimum = planCents(deal, { ...plan, minimum: 0 }) < cents(plan.minimum);
  if (usesMinimum) return `${formatMoney(plan.minimum)} minimum${split}`;
  if (plan.type === "flat_plus_down") {
    return `${formatMoney(plan.flatBase)} + ${plan.downPercent}% of ${formatMoney(deal.downPayment)} down${split}`;
  }
  const front = `${plan.frontendPercent}% of ${formatMoney(deal.frontGross)} front`;
  const back = plan.backendPercent > 0 && deal.backGross !== 0 ? ` + ${plan.backendPercent}% of ${formatMoney(deal.backGross)} back` : "";
  return `${front}${back}${split}`;
}

export const toInput = ({ loggedAt: _loggedAt, history: _history, ...input }: Deal): DealInput => input;

/** Corrects the paid total while keeping the dates of earlier payments. */
export function withPaidTotal(payments: Payment[], total: number, today: string): Payment[] {
  const change = cents(total) - sumCents(payments.map((p) => p.amount));
  if (payments.length === 0 || change > 0) return [...payments, { amount: dollars(change), date: today }];
  let toRemove = -change;
  return [...payments].reverse().map((payment) => {
    const taken = Math.min(toRemove, cents(payment.amount));
    toRemove -= taken;
    return { ...payment, amount: dollars(cents(payment.amount) - taken) };
  }).reverse();
}

export function describePlan(plan: PayPlan): string {
  const minimum = plan.minimum > 0 ? `, ${formatMoney(plan.minimum)} minimum` : "";
  if (plan.type === "flat") return `${formatMoney(plan.flatAmount)} per deal`;
  if (plan.type === "flat_plus_down") return `${formatMoney(plan.flatBase)} + ${plan.downPercent}% of the down${minimum}`;
  return `${plan.frontendPercent}% front, ${plan.backendPercent}% back${minimum}`;
}

/** Adds a plan, or replaces the one that starts the same day. */
export function withPlan(settings: Settings | null, plan: PayPlan): PayPlan[] {
  const others = (settings?.plans ?? []).filter((p) => p.from !== plan.from);
  return [...others, plan].sort((a, b) => a.from.localeCompare(b.from));
}
