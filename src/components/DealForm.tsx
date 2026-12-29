import { useState, type FormEvent } from "react";
import type { Deal, DealInput, PayPlan } from "../types";
import { explainPay, ifClosedToday, paidSoFar, payIfClosed, planOn, toInput, withPaidTotal } from "../lib/commission";
import { formatMoment } from "../lib/date";
import { formatMoney } from "../lib/format";
import { dealRecord } from "../lib/report";
import { Choices, Field, FormError, moneyText, parseMoney } from "./Fields";
import { Sheet } from "./Sheet";

interface DealFormProps {
  deal: Deal | null;
  plans: PayPlan[];
  today: string;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (deal: DealInput) => void;
  onDelete: (id: string) => void;
  onCopy: (text: string) => void;
}

const MONEY_KEYS = ["downPayment", "frontGross", "backGross", "agreed", "paid"] as const;
type MoneyKey = (typeof MONEY_KEYS)[number];

const KINDS = [{ value: "deal", label: "Deal" }, { value: "extra", label: "Bonus or spiff" }] as const;
const NEW_STAGES = [{ value: "working", label: "Working" }, { value: "sold", label: "Sold" }] as const;
const ALL_STAGES = [...NEW_STAGES, { value: "lost", label: "Lost" }, { value: "skated", label: "Skated" }] as const;

const newDeal = (today: string): DealInput => ({
  id: crypto.randomUUID(), rev: 0, kind: "deal", stage: "working", date: today, label: "", stockNumber: "", vehicle: "",
  downPayment: 0, frontGross: 0, backGross: 0, split: false, expectedOverride: null, payments: [], notes: "",
});

const startingMoney = (deal: DealInput): Record<MoneyKey, string> => ({
  downPayment: moneyText(deal.downPayment),
  frontGross: moneyText(deal.frontGross),
  backGross: moneyText(deal.backGross),
  agreed: deal.expectedOverride === null ? "" : String(deal.expectedOverride),
  paid: deal.payments.length === 0 ? "" : String(paidSoFar(deal)),
});

function applyMoney(form: DealInput, money: Record<MoneyKey, string>, today: string): DealInput {
  const amount = (key: MoneyKey): number => parseMoney(money[key]) || 0;
  const paidChanged = money.paid !== startingMoney(form).paid;
  return {
    ...form,
    downPayment: amount("downPayment"), frontGross: amount("frontGross"), backGross: amount("backGross"),
    expectedOverride: money.agreed.trim() === "" ? null : amount("agreed"),
    payments: !paidChanged ? form.payments : money.paid.trim() === "" ? [] : withPaidTotal(form.payments, amount("paid"), today),
  };
}

export function DealForm({ deal, plans, today, isSaving, error, onClose, onSave, onDelete, onCopy }: DealFormProps): JSX.Element {
  const [form, setForm] = useState<DealInput>(() => (deal ? toInput(deal) : newDeal(today)));
  const [money, setMoney] = useState(() => startingMoney(form));
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const set = (change: Partial<DealInput>): void => setForm((prev) => ({ ...prev, ...change }));
  const moneyField = (key: MoneyKey) => ({
    sign: "$" as const, value: money[key],
    onChange: (value: string) => setMoney((prev) => ({ ...prev, [key]: value })),
  });

  const current = applyMoney(form, money, today);
  const priced = ifClosedToday(current, today);
  const planType = planOn(priced.date, plans)?.type;
  const isExtra = form.kind === "extra";

  const changeStage = (stage: DealInput["stage"]): void => {
    // Closing an open deal makes today the sold date. Changing back restores the first contact.
    const wasOpen = deal && deal.stage !== "sold";
    set(wasOpen ? { stage, date: stage === "sold" ? today : deal.date } : { stage });
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (MONEY_KEYS.some((key) => Number.isNaN(parseMoney(money[key])))) { setProblem("Use plain dollar amounts, like 1250.50."); return; }
    if (isExtra && !current.expectedOverride) { setProblem("Add the bonus amount."); return; }
    setProblem(null);
    onSave(current);
  };

  return (
    <Sheet title={deal ? deal.label : isExtra ? "Log a bonus" : "Log a deal"} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {!deal && <Choices legend="What is it?" hideLegend options={KINDS} value={form.kind}
          onChange={(kind) => set({ kind, stage: kind === "extra" ? "sold" : "working" })} />}
        {!isExtra && <Choices legend="Where is it?" options={deal ? ALL_STAGES : NEW_STAGES} value={form.stage} onChange={changeStage} />}

        <Field label={isExtra ? "What for" : "Customer"} value={form.label} onChange={(label) => set({ label })} required maxLength={80}
          hint={isExtra ? undefined : "Initials or a first name is enough."} />
        {!isExtra && (
          <div className="pair">
            <Field label="Stock number" value={form.stockNumber} onChange={(stockNumber) => set({ stockNumber })} maxLength={50} />
            <Field label="Vehicle" value={form.vehicle} onChange={(vehicle) => set({ vehicle })} maxLength={100} />
          </div>
        )}
        <Field label={isExtra ? "Date earned" : form.stage === "sold" ? "Date sold" : "First contact"} type="date" required
          value={form.date} onChange={(date) => set({ date })} />

        {isExtra && <Field label="Amount" {...moneyField("agreed")} />}
        {!isExtra && planType === "flat_plus_down" && <Field label="Down payment" {...moneyField("downPayment")} />}
        {!isExtra && planType === "front_back_percent" && (
          <div className="pair">
            <Field label="Front gross" hint="After pack" {...moneyField("frontGross")} />
            <Field label="Back gross" {...moneyField("backGross")} />
          </div>
        )}
        {!isExtra && (
          <label className="check">
            <input type="checkbox" checked={form.split} onChange={(e) => set({ split: e.target.checked })} />
            Split with another salesperson
          </label>
        )}

        <div className="answer" aria-live="polite">
          <span>
            <strong style={{ display: "block" }}>{form.stage === "sold" ? "You should get" : "Pays if it closes"}</strong>
            <span className="hint">{explainPay(priced, plans)}</span>
          </span>
          <span className="figure">{formatMoney(payIfClosed(priced, plans))}</span>
        </div>

        {deal && form.stage === "sold" && (
          <Field label="Paid so far" hint="Leave blank if it hasn’t been on a check yet." {...moneyField("paid")} />
        )}

        <details open={!isExtra && form.expectedOverride !== null}>
          <summary>{isExtra ? "Notes" : "Different pay agreed, or notes"}</summary>
          <div className="stack">
            {!isExtra && <Field label="Agreed pay" hint="Your share, if it isn’t what the plan works out to. Use this for a zero-gross deal too." {...moneyField("agreed")} />}
            <div className="field">
              <label htmlFor="deal-notes">Notes</label>
              <textarea id="deal-notes" className="input" maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </div>
          </div>
        </details>

        {deal && (
          <details open={form.stage === "skated"}>
            <summary>Record</summary>
            <ol className="history">
              {deal.history.map((entry, index) => (
                <li key={`${entry.at}-${index}`}><time dateTime={entry.at}>{formatMoment(entry.at)}</time>{entry.text}</li>
              ))}
            </ol>
            <button type="button" className="text-button" onClick={() => onCopy(dealRecord(deal))}>Copy record</button>
          </details>
        )}

        {(problem ?? error) && <FormError>{problem ?? error}</FormError>}
        <div className="sheet-foot">
          {deal && (
            <button type="button" className="button danger" disabled={isSaving}
              onClick={() => (confirming ? onDelete(deal.id) : setConfirming(true))}>
              {confirming ? "Delete for good" : "Delete"}
            </button>
          )}
          <button type="submit" className="button solid" disabled={isSaving}>{isSaving ? "Saving" : "Save"}</button>
        </div>
      </form>
    </Sheet>
  );
}
