import type { Deal, PayPlan } from "../types";
import { balanceDue, explainPay, paidSoFar, payIfClosed, payStatus } from "./commission";
import { formatDay, formatMoment } from "./date";
import { formatMoney } from "./format";

export const dealName = (deal: Pick<Deal, "label" | "stockNumber">): string =>
  deal.stockNumber ? `${deal.label} (stock ${deal.stockNumber})` : deal.label;

/** Plain text to send to a manager or the office. */
export function shortReport(deals: Deal[], plans: PayPlan[], today: string): string {
  const short = deals.filter((deal) => payStatus(deal, plans) === "short");
  const total = short.reduce((sum, deal) => sum + Math.round(balanceDue(deal, plans) * 100), 0) / 100;
  const lines = short.map((deal) => [
    `${dealName(deal)}, ${formatDay(deal.date, today)}`,
    `  Should be ${formatMoney(payIfClosed(deal, plans))}: ${explainPay(deal, plans)}`,
    `  Paid ${formatMoney(paidSoFar(deal))}. Short ${formatMoney(balanceDue(deal, plans))}.`,
  ].join("\n"));
  return [`Commission to review, ${formatDay(today, today)}`, ...lines, `Total short: ${formatMoney(total)}`].join("\n\n");
}

/** One deal's full record, oldest entry first. */
export function dealRecord(deal: Deal): string {
  return [
    dealName(deal),
    deal.vehicle,
    `First logged ${formatMoment(deal.loggedAt)}`,
    ...deal.history.map((entry) => `${formatMoment(entry.at)}: ${entry.text}`),
  ].filter(Boolean).join("\n");
}
