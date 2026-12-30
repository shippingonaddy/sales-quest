import { useState, type ChangeEvent, type FormEvent } from "react";
import type { Ledger, PayPlan, Settings } from "../types";
import { describePlan, planOn, withPlan } from "../lib/commission";
import { formatDay } from "../lib/date";
import { plural } from "../lib/format";
import { markPaid, readBackup, type Backup } from "../lib/import-backup";
import { Choices, Field, FormError } from "./Fields";
import { draftFrom, PlanFields, readDraft } from "./PlanFields";
import { Sheet } from "./Sheet";

interface SettingsSheetProps {
  ledger: Ledger;
  settings: Settings;
  today: string;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (settings: Settings) => void;
  onImport: (backup: Backup) => void;
  onDeleteAll: () => void;
  onSignOut: () => void;
}

type PlanProps = Pick<SettingsSheetProps, "settings" | "today" | "isSaving" | "onSave">;

const CHANGES = [{ value: "new", label: "New plan" }, { value: "fix", label: "Fixing a mistake" }] as const;

/** A new plan has to be the latest one, or it would quietly refigure older deals. */
function startProblem(startsOn: string, plans: PayPlan[], today: string): string | null {
  const latest = plans[plans.length - 1];
  if (!latest || startsOn > latest.from) return null;
  return `Your latest plan started ${formatDay(latest.from, today)}. Pick a later day, choose Fixing a mistake, or remove that plan first.`;
}

function PlanList({ settings, today, isSaving, onSave }: PlanProps): JSX.Element | null {
  const [removing, setRemoving] = useState<string | null>(null);
  if (settings.plans.length < 2) return null;
  const remove = (from: string): void => {
    if (removing !== from) { setRemoving(from); return; }
    onSave({ ...settings, plans: settings.plans.filter((plan) => plan.from !== from) });
  };
  return (
    <div className="section">
      <h3>All plans</h3>
      <ul>
        {settings.plans.map((plan, index) => (
          <li key={plan.from} className="plan-row">
            <span><strong style={{ display: "block" }}>{index === 0 ? "First plan" : `From ${formatDay(plan.from, today)}`}</strong><span className="hint">{describePlan(plan)}</span></span>
            {index > 0 && (
              <button type="button" className="text-button" disabled={isSaving} onClick={() => remove(plan.from)}
                aria-label={`Remove the plan from ${formatDay(plan.from, today)}`}>
                {removing === plan.from ? "Remove for good" : "Remove"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {removing && <p className="hint">Its deals go back to the plan before it.</p>}
    </div>
  );
}

function PlanSection({ settings, today, isSaving, onSave }: PlanProps): JSX.Element {
  const current = planOn(today, settings.plans);
  const [draft, setDraft] = useState(() => draftFrom(current, settings, today));
  const [change, setChange] = useState<"new" | "fix">("new");
  const [startsOn, setStartsOn] = useState(today);
  const [problem, setProblem] = useState<string | null>(null);

  const read = readDraft(draft, current?.from ?? today);
  const planChanged = typeof read === "string" || JSON.stringify({ ...read, from: "" }) !== JSON.stringify({ ...read, ...current, from: "" });

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (typeof read === "string") { setProblem(read); return; }
    const isNew = planChanged && change === "new";
    const badStart = isNew ? startProblem(startsOn, settings.plans, today) : null;
    if (badStart) { setProblem(badStart); return; }
    setProblem(null);
    const plan = isNew ? { ...read, from: startsOn } : read;
    onSave({ ...settings, plans: withPlan(settings, plan), payPeriod: draft.payPeriod, periodStart: draft.periodStart });
  };

  return (
    <form className="section stack" onSubmit={submit}>
      <h3>Pay plan</h3>
      <PlanFields draft={draft} onChange={setDraft} />
      {planChanged && (
        <>
          <Choices legend="Why the change?" options={CHANGES} value={change} onChange={setChange} />
          {change === "new"
            ? <Field label="New plan starts" type="date" required value={startsOn} onChange={setStartsOn} hint="Deals before this day keep the old plan." />
            : <p className="hint">Every deal on the current plan is refigured.</p>}
        </>
      )}
      {problem && <FormError>{problem}</FormError>}
      <button type="submit" className="button solid wide" disabled={isSaving}>Save pay plan</button>
    </form>
  );
}

function download(ledger: Ledger, today: string): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(ledger, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `sales-quest-${today}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function DataSection({ ledger, settings, today, isSaving, onImport, onDeleteAll }: Omit<SettingsSheetProps, "error" | "onClose" | "onSave" | "onSignOut">): JSX.Element {
  const [found, setFound] = useState<Backup | null>(null);
  const [alreadyPaid, setAlreadyPaid] = useState(true);
  const [withPlans, setWithPlans] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  const pick = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { setFound(readBackup(await file.text())); setProblem(null); }
    catch { setFound(null); setProblem("That isn’t a Sales Quest backup file."); }
  };

  const bringIn = ({ deals, settings: saved, isOld }: Backup): void => onImport({
    isOld,
    deals: isOld && alreadyPaid ? markPaid(deals, settings.plans) : deals,
    // The box is about pay plans, so the look stays as it is.
    settings: withPlans && saved ? { ...saved, theme: settings.theme } : null,
  });

  return (
    <div className="section stack">
      <h3>Your data</h3>
      <p className="mute">Only your deals and pay plan are stored, in private storage on Vercel. No tracking, no ads, nothing shared. Social Security and card numbers are refused. A daily copy is kept for 30 days.</p>
      <button type="button" className="button wide" onClick={() => download(ledger, today)}>Download everything</button>
      <div className="field">
        <label htmlFor="backup-file">Bring in a backup file</label>
        <input id="backup-file" className="input" type="file" accept=".json,application/json" onChange={(event) => void pick(event)} />
      </div>
      {found && (
        <>
          <p>Found {plural(found.deals.length, "deal")}. A deal you already have is replaced, and new ones get today’s logged time. Keep the file: it holds the original times.</p>
          {found.isOld && (
            <label className="check">
              <input type="checkbox" checked={alreadyPaid} onChange={(e) => setAlreadyPaid(e.target.checked)} />
              These were already paid in full
            </label>
          )}
          {found.isOld && alreadyPaid && <p className="hint">Old files don’t say what you were paid, so it’s filled in from your current pay plan.</p>}
          {found.settings && (
            <label className="check">
              <input type="checkbox" checked={withPlans} onChange={(e) => setWithPlans(e.target.checked)} />
              Use the pay plans in this file too
            </label>
          )}
          <button type="button" className="button wide" disabled={isSaving}
            onClick={() => bringIn(found)}>
            Bring in {plural(found.deals.length, "deal")}
          </button>
        </>
      )}
      {problem && <FormError>{problem}</FormError>}
      <button type="button" className="button danger wide" disabled={isSaving} onClick={() => (confirming ? onDeleteAll() : setConfirming(true))}>
        {confirming ? "Yes, delete everything for good" : "Delete everything"}
      </button>
      {confirming && <p className="hint">This removes every deal, your pay plan and the daily copies. It can’t be undone.</p>}
    </div>
  );
}

export function SettingsSheet(props: SettingsSheetProps): JSX.Element {
  const { error, onClose, onSignOut } = props;
  return (
    <Sheet title="Settings" onClose={onClose}>
      <div className="stack">
        {error && <FormError>{error}</FormError>}
        <PlanSection {...props} />
        <PlanList {...props} />
        <DataSection {...props} />
        <div className="section"><button type="button" className="button wide" onClick={onSignOut}>Sign out</button></div>
      </div>
    </Sheet>
  );
}
