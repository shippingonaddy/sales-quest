import { useState, type FormEvent } from "react";
import { FormError } from "../components/Fields";
import { draftFrom, PlanFields, readDraft } from "../components/PlanFields";
import type { Settings } from "../types";

// The first plan covers every deal, however old.
const BEGINNING = "2000-01-01";

interface SetupProps { today: string; isSaving: boolean; error: string | null; onSave: (settings: Settings) => void; }

export function Setup({ today, isSaving, error, onSave }: SetupProps): JSX.Element {
  const [draft, setDraft] = useState(() => draftFrom(null, null, today));
  const [problem, setProblem] = useState<string | null>(null);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const plan = readDraft(draft, BEGINNING);
    if (typeof plan === "string") { setProblem(plan); return; }
    setProblem(null);
    onSave({ plans: [plan], payPeriod: draft.payPeriod, periodStart: draft.periodStart });
  };

  return (
    <main className="page">
      <div className="topbar"><span className="wordmark">Sales Quest</span></div>
      <form className="empty stack" onSubmit={submit}>
        <div>
          <h1 style={{ fontSize: "1.5rem" }}>Set your pay plan</h1>
          <p className="mute">Every deal is checked against this.</p>
        </div>
        <PlanFields draft={draft} onChange={setDraft} />
        {(problem ?? error) && <FormError>{problem ?? error}</FormError>}
        <button type="submit" className="button solid wide" disabled={isSaving}>{isSaving ? "Saving" : "Save pay plan"}</button>
      </form>
    </main>
  );
}
