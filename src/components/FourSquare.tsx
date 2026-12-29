import type { PayStatus, Totals } from "../lib/commission";
import { formatMoney } from "../lib/format";

export type BoxFilter = Extract<PayStatus, "paid" | "owed" | "short" | "working">;

interface FourSquareProps {
  totals: Totals;
  month: string;
  filter: BoxFilter | null;
  onFilter: (filter: BoxFilter | null) => void;
}

const LONG_FIGURE = 7;

export function FourSquare({ totals, month, filter, onFilter }: FourSquareProps): JSX.Element {
  const boxes: { id: BoxFilter; name: string; amount: number; note: string; copy?: string }[] = [
    { id: "paid", name: "Paid", amount: totals.paidThisMonth, note: `in ${month}` },
    { id: "owed", name: "Owed", amount: totals.owed, note: "sold, not paid yet", copy: "canary" },
    { id: "short", name: "Short", amount: totals.short, note: "missing from checks", copy: "pink" },
    { id: "working", name: "Could make", amount: totals.couldMake, note: "if they close" },
  ];
  const everything = totals.paidThisMonth + totals.owed + totals.short + totals.couldMake;

  return (
    <section aria-label="Your pay">
      <div className="square">
        {boxes.map((box) => (
          <button key={box.id} type="button" className="box" aria-pressed={filter === box.id}
            data-copy={box.amount > 0 ? box.copy : undefined}
            onClick={() => onFilter(filter === box.id ? null : box.id)}>
            <span className="box-name">{box.name}</span>
            <span>
              <span className="figure box-figure" style={{ display: "block" }} data-long={formatMoney(box.amount).length > LONG_FIGURE}>
                {formatMoney(box.amount)}
              </span>
              <span className="box-note">{box.note}</span>
            </span>
          </button>
        ))}
      </div>
      {everything > totals.paidThisMonth && (
        <p className="sum">If it all closes and pays, that’s <strong>{formatMoney(everything)}</strong>.</p>
      )}
    </section>
  );
}
