import type { DealInput, PayPlan } from "../types";
import { payIfClosed } from "./commission";

// Reads both the current export and the files the old version made.

type Loose = Record<string, unknown>;

const isObject = (value: unknown): value is Loose => typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): Loose[] => (Array.isArray(value) ? value.filter(isObject) : []);
const text = (value: unknown, max: number): string => (typeof value === "string" ? value.trim().slice(0, max) : "");
const number = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? value : 0);

const blank = { stockNumber: "", vehicle: "", downPayment: 0, frontGross: 0, backGross: 0, split: false, notes: "" };

function fromOldSale(sale: Loose): DealInput {
  return {
    ...blank,
    id: text(sale.id, 80), kind: "deal", stage: "sold", date: text(sale.date, 10),
    label: text(sale.customer, 80) || "No name",
    stockNumber: text(sale.stockNumber, 50),
    vehicle: [sale.year, sale.make, sale.model].map((v) => text(v, 40)).filter(Boolean).join(" ").slice(0, 100),
    downPayment: number(sale.downPayment), frontGross: number(sale.frontGross), backGross: number(sale.backGross),
    split: sale.split === true, expectedOverride: null, payments: [], notes: text(sale.notes, 1000),
  };
}

function fromOldBonus(bonus: Loose): DealInput {
  return {
    ...blank,
    id: text(bonus.id, 80), kind: "extra", stage: "sold", date: text(bonus.date, 10),
    label: text(bonus.label, 80) || "Bonus", expectedOverride: number(bonus.amount), payments: [],
  };
}

function stripRecord(deal: Loose): DealInput {
  const { loggedAt: _loggedAt, history: _history, ...input } = deal;
  // The server checks every field before anything is saved.
  return input as unknown as DealInput;
}

export function readBackup(raw: string): { deals: DealInput[]; isOld: boolean } {
  const file: unknown = JSON.parse(raw);
  if (!isObject(file)) throw new Error("Not a Sales Quest file");
  if (Array.isArray(file.deals)) return { deals: list(file.deals).map(stripRecord), isOld: false };

  const months = isObject(file.months) ? Object.values(file.months).filter(isObject) : [];
  const sales = [...months.flatMap((m) => list(m.sales)), ...list(isObject(file.data) ? file.data.sales : file.sales)];
  const deals = [...sales.map(fromOldSale), ...list(file.bonuses).map(fromOldBonus)].filter((d) => d.id && d.date);
  if (deals.length === 0) throw new Error("No deals in that file");
  return { deals, isOld: true };
}

/** Marks sold deals as fully paid, for old records that never tracked pay. */
export const markPaid = (deals: DealInput[], plans: PayPlan[]): DealInput[] =>
  deals.map((deal) => ({ ...deal, payments: [{ amount: payIfClosed(deal, plans), date: deal.date }] }));
