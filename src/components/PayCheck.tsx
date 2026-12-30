import { useMemo, useState, type FormEvent } from "react";
import type { Deal, DealInput, Settings } from "../types";
import { balanceDue, explainPay, payStatus, toInput } from "../lib/commission";
import { formatDay, lastClosedPeriodEnd } from "../lib/date";
import { formatMoney } from "../lib/format";
import { dealName } from "../lib/report";
import { Choices, Field, FormError, parseMoney } from "./Fields";
import { Sheet } from "./Sheet";

interface PayCheckProps {
  deals: Deal[];
  settings: Settings;
  today: string;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (deals: DealInput[]) => void;
}

type Mark = "paid" | "missing" | "later";
interface Answer { mark: Mark; amount: string; }

const cents = (value: number): number => Math.round(value * 100);
const OWED_MARKS = [{ value: "paid", label: "On it" }, { value: "missing", label: "Missing" }, { value: "later", label: "Next check" }] as const;
const SHORT_MARKS = [{ value: "later", label: "Still short" }, { value: "paid", label: "Made up" }] as const;

export function PayCheck({ deals, settings, today, isSaving, error, onClose, onSave }: PayCheckProps): JSX.Element {
  const { plans } = settings;
  const [through, setThrough] = useState(() => lastClosedPeriodEnd(settings, today));
  const [payday, setPayday] = useState(today);
  const [checkTotal, setCheckTotal] = useState("");
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [problem, setProblem] = useState<string | null>(null);

  const due = useMemo(() => {
    const oldestFirst = [...deals].sort((a, b) => a.date.localeCompare(b.date)).filter((d) => balanceDue(d, plans) > 0);
    const owed = oldestFirst.filter((d) => payStatus(d, plans) === "owed" && d.date <= through);
    // Older short deals come last, in case this check makes one up.
    return [...owed, ...oldestFirst.filter((d) => payStatus(d, plans) === "short")];
  }, [deals, plans, through]);

  const blanks = deals.filter((d) => payStatus(d, plans) === "blank" && d.date <= through);

  const answerFor = (deal: Deal): Answer => answers[deal.id]
    ?? { mark: payStatus(deal, plans) === "short" ? "later" : "paid", amount: String(balanceDue(deal, plans)) };
  const setAnswer = (deal: Deal, change: Partial<Answer>): void =>
    setAnswers((prev) => ({ ...prev, [deal.id]: { ...answerFor(deal), ...change } }));

  const rows = due.map((deal) => ({ deal, answer: answerFor(deal), balance: balanceDue(deal, plans) }));
  const counted = rows.filter((row) => row.answer.mark !== "later");
  const expected = counted.reduce((sum, row) => sum + cents(row.balance), 0);
  const marked = counted.reduce((sum, row) => sum + (row.answer.mark === "paid" ? cents(parseMoney(row.answer.amount) || 0) : 0), 0);
  const typed = checkTotal.trim() === "" ? null : cents(parseMoney(checkTotal) || 0);
  const gap = expected - (typed ?? marked);
  const unexplained = typed === null ? 0 : marked - typed;

  // Nothing typed or marked down yet, so there is nothing to judge.
  const isWaiting = typed === null && gap === 0;
  const verdict = gap > 0 ? `${formatMoney(gap / 100)} short` : gap < 0 ? `${formatMoney(-gap / 100)} over` : "It adds up";

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const badAmount = counted.some((row) => row.answer.mark === "paid" && !(parseMoney(row.answer.amount) >= 0));
    if (badAmount || Number.isNaN(parseMoney(checkTotal))) { setProblem("Use plain dollar amounts, like 1250.50."); return; }
    if (counted.length === 0) { setProblem("Mark at least one deal first."); return; }
    if (unexplained > 0) {
      setProblem(`The deals add up to ${formatMoney(unexplained / 100)} more than the check. Lower the one that was cut, or mark one missing.`);
      return;
    }
    setProblem(null);
    onSave(counted.map(({ deal, answer }) => {
      const amount = answer.mark === "paid" ? parseMoney(answer.amount) : 0;
      return { ...toInput(deal), payments: [...deal.payments, { amount, date: payday }] };
    }));
  };

  return (
    <Sheet title="Check your pay" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="pair">
          <Field label="Deals sold through" type="date" required value={through} onChange={setThrough} />
          <Field label="Payday" type="date" required value={payday} onChange={setPayday} />
        </div>
        <Field label="Commission on the check" sign="$" required hint="Before taxes. Not the deposit amount." value={checkTotal} onChange={setCheckTotal} />

        {blanks.length > 0 && (
          <div className="result" data-copy="canary">
            <strong style={{ display: "block" }}>Not counted: {blanks.map(dealName).join(", ")}</strong>
            Add the gross first, or this check can look right when it isn’t.
          </div>
        )}
        {rows.length === 0 && <p className="mute">Nothing was due by then. Pick a later date, or log the deal first.</p>}
        {rows.length > 0 && (
          <>
            <div className="result" data-copy={gap > 0 ? "pink" : undefined} aria-live="polite">
              <p>{isWaiting ? "This check should be" : `This check should be ${formatMoney(expected / 100)}.`}</p>
              <p className="figure">{isWaiting ? formatMoney(expected / 100) : verdict}</p>
              {unexplained > 0 && <p>Find the deal that was cut and lower it by {formatMoney(unexplained / 100)}, or mark one missing.</p>}
              {unexplained < 0 && <p>The check has {formatMoney(-unexplained / 100)} more than the deals below.</p>}
            </div>
            <div>
              {rows.map(({ deal, answer, balance }) => {
                const isShort = payStatus(deal, plans) === "short";
                return (
                  <div key={deal.id} className="pay-row">
                    <div className="pay-line">
                      <span><strong style={{ display: "block" }}>{dealName(deal)}</strong><span className="hint">{formatDay(deal.date, today)}, {explainPay(deal, plans)}</span></span>
                      <span className="figure deal-figure">{formatMoney(balance)}</span>
                    </div>
                    <Choices<Mark> legend={`Was ${deal.label} on this check?`} hideLegend options={isShort ? SHORT_MARKS : OWED_MARKS}
                      value={answer.mark} onChange={(mark) => setAnswer(deal, { mark })} />
                    {answer.mark === "paid" && (
                      <Field label={`What they paid on ${deal.label}`} sign="$" value={answer.amount} onChange={(amount) => setAnswer(deal, { amount })} />
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
        {(problem ?? error) && <FormError>{problem ?? error}</FormError>}
        {rows.length > 0 && <button type="submit" className="button solid wide" disabled={isSaving}>{isSaving ? "Saving" : "Save this check"}</button>}
      </form>
    </Sheet>
  );
}
