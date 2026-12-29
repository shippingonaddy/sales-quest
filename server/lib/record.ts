import { formatDay } from "../../src/lib/date";
import { formatMoney } from "../../src/lib/format";
import type { Deal, DealInput, HistoryEntry, Ledger } from "./types";

// ─── Deal history ─────────────────────────────────────────────────────────────
// The server writes the log time and every change, so the record of who was
// working a customer first does not depend on the phone's clock.

const MAX_HISTORY = 100;
const STAGE_NAMES: Record<Deal["stage"], string> = {
  working: "Working", sold: "Sold", lost: "Lost", skated: "Skated",
};

// No "today" to compare with, so the year is always written out.
const day = (value: string): string => formatDay(value, "");
const money = (value: number | null): string => (value === null ? "none" : formatMoney(value));

function describePayments(before: DealInput, after: DealInput): string[] {
  if (JSON.stringify(before.payments) === JSON.stringify(after.payments)) return [];
  const added = after.payments.slice(before.payments.length);
  const onlyAdded = added.length > 0
    && JSON.stringify(after.payments.slice(0, before.payments.length)) === JSON.stringify(before.payments);
  if (onlyAdded) {
    return added.map((p) => (p.amount === 0 ? `Missing from check on ${day(p.date)}` : `Paid ${money(p.amount)} on ${day(p.date)}`));
  }
  const total = after.payments.reduce((sum, p) => sum + Math.round(p.amount * 100), 0) / 100;
  return [after.payments.length === 0 ? "Payment cleared" : `Paid total corrected to ${money(total)}`];
}

export function describeChanges(before: DealInput, after: DealInput): string[] {
  const changes: string[] = [];
  const track = (name: string, from: string, to: string): void => {
    if (from !== to) changes.push(`${name}: ${from || "blank"} to ${to || "blank"}`);
  };
  track("Stage", STAGE_NAMES[before.stage], STAGE_NAMES[after.stage]);
  track("Date", day(before.date), day(after.date));
  track("Name", before.label, after.label);
  track("Stock number", before.stockNumber, after.stockNumber);
  track("Vehicle", before.vehicle, after.vehicle);
  track("Down payment", money(before.downPayment), money(after.downPayment));
  track("Front gross", money(before.frontGross), money(after.frontGross));
  track("Back gross", money(before.backGross), money(after.backGross));
  track("Split", before.split ? "yes" : "no", after.split ? "yes" : "no");
  track("Agreed pay", money(before.expectedOverride), money(after.expectedOverride));
  if (before.notes !== after.notes) changes.push("Notes edited");
  return [...changes, ...describePayments(before, after)];
}

function stamp(input: DealInput, existing: Deal | undefined, now: string): Deal {
  if (!existing) {
    const first = input.kind === "extra" ? "Bonus logged" : `Logged as ${STAGE_NAMES[input.stage]}`;
    return { ...input, loggedAt: now, history: [{ at: now, text: first }] };
  }
  const added: HistoryEntry[] = describeChanges(existing, input).map((text) => ({ at: now, text }));
  const [first, ...rest] = [...existing.history, ...added];
  // Always keep the first entry: it is the claim on the customer.
  const history = first ? [first, ...rest.slice(-(MAX_HISTORY - 1))] : added;
  return { ...input, loggedAt: existing.loggedAt, history };
}

export function applyDeals(ledger: Ledger, inputs: DealInput[], now: string): Ledger {
  const incoming = new Map(inputs.map((input) => [input.id, input]));
  const known = new Set(ledger.deals.map((deal) => deal.id));
  const updated = ledger.deals.map((deal) => {
    const input = incoming.get(deal.id);
    return input ? stamp(input, deal, now) : deal;
  });
  const created = [...incoming.values()]
    .filter((input) => !known.has(input.id))
    .map((input) => stamp(input, undefined, now));
  return { ...ledger, deals: [...updated, ...created] };
}
