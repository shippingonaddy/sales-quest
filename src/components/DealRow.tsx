import { memo } from "react";
import type { Deal, PayPlan } from "../types";
import { balanceDue, ifClosedToday, paidSoFar, payIfClosed, payStatus, type PayStatus } from "../lib/commission";
import { daysBetween, formatDay } from "../lib/date";
import { formatMoney, plural } from "../lib/format";

interface DealRowProps { deal: Deal; plans: PayPlan[]; today: string; onOpen: (deal: Deal) => void; }

const COPY: Partial<Record<PayStatus, "canary" | "pink">> = { blank: "canary", owed: "canary", short: "pink" };

function describe(deal: Deal, plans: PayPlan[], today: string): { amount: number; tag: string } {
  const status = payStatus(deal, plans);
  const age = Math.max(0, daysBetween(deal.date, today));
  const pay = payIfClosed(ifClosedToday(deal, today), plans);
  if (status === "lost") return { amount: pay, tag: "Lost" };
  if (status === "skated") return { amount: pay, tag: "Skated" };
  if (status === "paid") {
    const last = deal.payments[deal.payments.length - 1];
    return { amount: paidSoFar(deal), tag: last ? `Paid ${formatDay(last.date, today)}` : "Paid" };
  }
  if (status === "short") return { amount: balanceDue(deal, plans), tag: "Short" };
  if (pay === 0) return { amount: 0, tag: "Add the numbers" };
  if (status === "working") return { amount: pay, tag: age === 0 ? "New today" : `Working ${plural(age, "day")}` };
  return { amount: pay, tag: age === 0 ? "Owed" : `Owed ${plural(age, "day")}` };
}

export const DealRow = memo(function DealRow({ deal, plans, today, onOpen }: DealRowProps): JSX.Element {
  const { amount, tag } = describe(deal, plans, today);
  const detail = [deal.vehicle, deal.stockNumber && `Stock ${deal.stockNumber}`, deal.split && "Split", deal.kind === "extra" && "Bonus"]
    .filter(Boolean).join(", ");
  return (
    <li>
      <button type="button" className="deal" onClick={() => onOpen(deal)}>
        <span>
          <span className="deal-name" style={{ display: "block" }}>{deal.label}</span>
          <span className="deal-detail" style={{ display: "block" }}>{detail || formatDay(deal.date, today)}</span>
        </span>
        <span className="deal-money">
          <span className="figure deal-figure" style={{ display: "block" }}>{formatMoney(amount)}</span>
          <span className="tag" data-copy={COPY[payStatus(deal, plans)]}>{tag}</span>
        </span>
      </button>
    </li>
  );
});
