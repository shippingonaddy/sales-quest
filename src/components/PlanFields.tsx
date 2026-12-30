import type { PayPlan, Settings } from "../types";
import { Choices, Field, moneyText, parseMoney } from "./Fields";

type AmountKey = "flatAmount" | "flatBase" | "downPercent" | "frontendPercent" | "backendPercent" | "minimum";
const AMOUNT_KEYS: AmountKey[] = ["flatAmount", "flatBase", "downPercent", "frontendPercent", "backendPercent", "minimum"];

export interface PlanDraft {
  type: PayPlan["type"];
  amounts: Record<AmountKey, string>;
  payPeriod: Settings["payPeriod"];
  periodStart: string;
}

const TYPES = [
  { value: "flat_plus_down", label: "Flat plus percent of the down" },
  { value: "flat", label: "Flat amount per deal" },
  { value: "front_back_percent", label: "Percent of front and back" },
] as const;
const PERIODS = [
  { value: "weekly", label: "Weekly" }, { value: "biweekly", label: "Every 2 weeks" },
  { value: "semimonthly", label: "15th and last day" }, { value: "monthly", label: "Monthly" },
] as const;

// The plan on the landing page: $100 a deal plus 10% of the down.
const STARTER: Partial<Record<AmountKey, number>> = { flatBase: 100, downPercent: 10 };

export function draftFrom(plan: PayPlan | null, settings: Settings | null, today: string): PlanDraft {
  return {
    type: plan?.type ?? "flat_plus_down",
    amounts: Object.fromEntries(AMOUNT_KEYS.map((key) => [key, moneyText((plan ?? STARTER)[key] ?? 0)])) as PlanDraft["amounts"],
    payPeriod: settings?.payPeriod ?? "biweekly",
    periodStart: settings?.periodStart ?? today,
  };
}

/** Returns the finished plan, or the message to show. */
export function readDraft(draft: PlanDraft, from: string): PayPlan | string {
  const values = Object.fromEntries(AMOUNT_KEYS.map((key) => [key, parseMoney(draft.amounts[key])])) as Record<AmountKey, number>;
  if (Object.values(values).some((v) => !(v >= 0))) return "Use plain numbers, like 25 or 150.50.";
  if ([values.downPercent, values.frontendPercent, values.backendPercent].some((v) => v > 100)) return "A percent can’t be over 100.";
  const main = { flat: values.flatAmount, flat_plus_down: values.flatBase + values.downPercent, front_back_percent: values.frontendPercent + values.backendPercent };
  if (main[draft.type] === 0) return "Fill in what you get per deal.";
  return { ...values, type: draft.type, from };
}

export function PlanFields({ draft, onChange }: { draft: PlanDraft; onChange: (draft: PlanDraft) => void }): JSX.Element {
  const amount = (key: AmountKey) => ({
    value: draft.amounts[key],
    onChange: (value: string) => onChange({ ...draft, amounts: { ...draft.amounts, [key]: value } }),
  });
  const needsStart = draft.payPeriod === "weekly" || draft.payPeriod === "biweekly";
  return (
    <>
      <Choices tall legend="How are you paid?" options={TYPES} value={draft.type} onChange={(type) => onChange({ ...draft, type })} />
      {draft.type === "flat" && <Field label="Per deal" sign="$" {...amount("flatAmount")} />}
      {draft.type === "flat_plus_down" && (
        <div className="pair">
          <Field label="Per deal" sign="$" {...amount("flatBase")} />
          <Field label="Of the down payment" sign="%" {...amount("downPercent")} />
        </div>
      )}
      {draft.type === "front_back_percent" && (
        <div className="pair">
          <Field label="Front end" sign="%" {...amount("frontendPercent")} />
          <Field label="Back end" sign="%" {...amount("backendPercent")} />
        </div>
      )}
      {draft.type !== "flat" && <Field label="Minimum per deal" sign="$" hint="Your mini. Leave blank if there isn’t one." {...amount("minimum")} />}
      <Choices tall legend="When do pay periods end?" options={PERIODS} value={draft.payPeriod} onChange={(payPeriod) => onChange({ ...draft, payPeriod })} />
      {needsStart && <Field label="First day of any pay period" type="date" required value={draft.periodStart}
        onChange={(periodStart) => onChange({ ...draft, periodStart })} />}
    </>
  );
}
