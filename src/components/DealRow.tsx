import { memo } from "react";
import type { Deal, PayPlan } from "../types";
import { balanceDue, ifClosedToday, payIfClosed, payStatus } from "../lib/commission";
import { daysBetween } from "../lib/date";
import { formatMoney, plural } from "../lib/format";
import { isSale, saleXp } from "../lib/progress";

interface DealRowProps { deal: Deal; plans: PayPlan[]; today: string; onOpen: (deal: Deal) => void; }

/** Money trouble outranks everything else on the row. */
function noteFor(deal: Deal, plans: PayPlan[], today: string): { text: string; isAlert?: boolean } {
  const status = payStatus(deal, plans);
  if (status === "short") return { text: `Short ${formatMoney(balanceDue(deal, plans))}`, isAlert: true };
  if (status === "blank") return { text: "Add the gross", isAlert: true };
  if (status === "lost") return { text: "Lost" };
  if (status === "skated") return { text: "Skated", isAlert: true };
  if (status === "working") {
    const age = Math.max(0, daysBetween(deal.date, today));
    return { text: age === 0 ? "Working since today" : `Working ${plural(age, "day")}` };
  }
  return { text: isSale(deal) ? `+${saleXp(deal.split)} XP` : "" };
}

export const DealRow = memo(function DealRow({ deal, plans, today, onOpen }: DealRowProps): JSX.Element {
  const note = noteFor(deal, plans, today);
  const type = deal.kind === "extra" ? "Bonus" : deal.split ? "Split" : "Full";
  const tone = deal.stage !== "sold" ? "mute" : deal.kind === "extra" ? "streak" : deal.split ? "sales" : "pay";
  const detail = [deal.vehicle, deal.stockNumber && `Stock ${deal.stockNumber}`].filter(Boolean).join(", ");
  return (
    <li>
      <button type="button" className="deal" data-tone={tone} onClick={() => onOpen(deal)}>
        <span className="deal-who">
          <span className="deal-name">{deal.label}</span>
          <span className="deal-detail"><span className="pill">{type}</span>{detail}</span>
        </span>
        <span className="deal-money">
          <span className="figure deal-figure">{formatMoney(payIfClosed(ifClosedToday(deal, today), plans))}</span>
          <span className={note.isAlert ? "deal-note alert" : "deal-note"}>{note.text}</span>
        </span>
      </button>
    </li>
  );
});
