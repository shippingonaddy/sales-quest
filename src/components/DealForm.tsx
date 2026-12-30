import { useState, type FormEvent } from "react";
import type { Deal, DealInput, PayPlan } from "../types";
import { explainPay, ifClosedToday, paidSoFar, payIfClosed, planOn, toInput, withPaidTotal } from "../lib/commission";
import { formatMoment } from "../lib/date";
import { formatMoney } from "../lib/format";
import { saleXp } from "../lib/progress";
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

const KINDS = [{ value: "deal", label: "Sale" }, { value: "extra", label: "Bonus" }] as const;
const SHARES = [{ value: "full", label: "Full deal" }, { value: "split", label: "Split" }] as const;
const NEW_STAGES = [{ value: "sold", label: "Sold" }, { value: "working", label: "Still working" }] as const;
const ALL_STAGES = [...NEW_STAGES, { value: "lost", label: "Lost" }, { value: "skated", label: "Skated" }] as const;

const newDeal = (today: string): DealInput => ({
  id: crypto.randomUUID(), rev: 0, kind: "deal", stage: "sold", date: today, label: "", stockNumber: "", vehicle: "",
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
    if (!form.date) { setProblem("Pick a date under More details."); return; }
    if (MONEY_KEYS.some((key) => Number.isNaN(parseMoney(money[key])))) { setProblem("Use plain dollar amounts, like 1250.50."); return; }
    if (isExtra && !current.expectedOverride) { setProblem("Add the bonus amount."); return; }
    setProblem(null);
    onSave(current);
  };

  const isClosing = !isExtra && form.stage === "sold" && deal?.stage !== "sold";
  const saveLabel = isClosing ? `Log sale +${saleXp(form.split)} XP` : isExtra && !deal ? "Log bonus" : "Save";
  const dateLabel = isExtra ? "Date earned" : form.stage === "sold" ? "Date sold" : "First contact";

  return (
    <Sheet title={deal ? deal.label : isExtra ? "Log a bonus" : "Log a sale"} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        {!deal && <Choices legend="What is it?" hideLegend options={KINDS} value={form.kind} onChange={(kind) => set({ kind, stage: "sold" })} />}
        <Field label={isExtra ? "What for" : "Customer"} value={form.label} onChange={(label) => set({ label })} required maxLength={80}
          placeholder={isExtra ? "Weekend spiff" : "First name or initials"} />

        {isExtra && <Field label="Amount" {...moneyField("agreed")} />}
        {!isExtra && planType === "flat_plus_down" && <Field label="Down payment" {...moneyField("downPayment")} />}
        {!isExtra && planType === "front_back_percent" && (
          <div className="pair">
            <Field label="Front gross" hint="After pack" {...moneyField("frontGross")} />
            <Field label="Back gross" {...moneyField("backGross")} />
          </div>
        )}
        {!isExtra && <Choices legend="Full or split?" hideLegend options={SHARES} value={form.split ? "split" : "full"} onChange={(share) => set({ split: share === "split" })} />}

        {!isExtra && (
          <div className="answer panel" data-tone="pay" aria-live="polite">
            <span><strong>{form.stage === "sold" ? "You earn" : "Pays if it closes"}</strong><span className="hint">{explainPay(priced, plans)}</span></span>
            <span className="figure">{formatMoney(payIfClosed(priced, plans))}</span>
          </div>
        )}

        <details open={deal !== null}>
          <summary>More details</summary>
          <div className="stack">
            {!isExtra && <Choices legend="Where is it?" options={deal ? ALL_STAGES : NEW_STAGES} value={form.stage} onChange={changeStage} />}
            <Field label={dateLabel} type="date" value={form.date} onChange={(date) => set({ date })} />
            {!isExtra && (
              <div className="pair">
                <Field label="Vehicle" value={form.vehicle} onChange={(vehicle) => set({ vehicle })} maxLength={100} />
                <Field label="Stock number" value={form.stockNumber} onChange={(stockNumber) => set({ stockNumber })} maxLength={50} />
              </div>
            )}
            {deal && form.stage === "sold" && <Field label="Paid so far" hint="Leave blank if it hasn’t been on a check yet." {...moneyField("paid")} />}
            {!isExtra && <Field label="Different pay agreed" hint="Your share, if it isn’t what your plan works out to." {...moneyField("agreed")} />}
            <div className="field">
              <label htmlFor="deal-notes">Notes</label>
              <textarea id="deal-notes" className="input" maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} />
            </div>
          </div>
        </details>

        {deal && <DealRecord deal={deal} onCopy={onCopy} />}

        {(problem ?? error) && <FormError>{problem ?? error}</FormError>}
        <div className="sheet-foot">
          {deal && (
            <button type="button" className="button danger" disabled={isSaving}
              onClick={() => (confirming ? onDelete(deal.id) : setConfirming(true))}>
              {confirming ? "Delete for good" : "Delete"}
            </button>
          )}
          <button type="submit" className="button solid" disabled={isSaving}>{isSaving ? "Saving" : saveLabel}</button>
        </div>
      </form>
    </Sheet>
  );
}

/** The dated proof of who had the customer first. */
function DealRecord({ deal, onCopy }: { deal: Deal; onCopy: (text: string) => void }): JSX.Element {
  return (
    <details open={deal.stage === "skated"}>
      <summary>Record</summary>
      <ol className="history">
        {deal.history.map((entry, index) => (
          <li key={`${entry.at}-${index}`}><time dateTime={entry.at}>{formatMoment(entry.at)}</time>{entry.text}</li>
        ))}
      </ol>
      <button type="button" className="text-button" onClick={() => onCopy(dealRecord(deal))}>Copy record</button>
    </details>
  );
}
