import { useCallback, useMemo, useState } from "react";
import { Settings as Gear } from "lucide-react";
import { DealForm } from "../components/DealForm";
import { DealRow } from "../components/DealRow";
import { FourSquare, type BoxFilter } from "../components/FourSquare";
import { PayCheck } from "../components/PayCheck";
import { ReportSheet } from "../components/ReportSheet";
import { SettingsSheet } from "../components/SettingsSheet";
import { ToastContainer } from "../components/ToastContainer";
import { useDeleteAll, useDeleteDeal, useImport, useSaveDeals, useSaveSettings } from "../hooks/useSalesMutations";
import { useToast } from "../hooks/useToast";
import { getTotals, payStatus } from "../lib/commission";
import { formatMonth, toUserTz } from "../lib/date";
import { plural } from "../lib/format";
import { shortReport } from "../lib/report";
import type { Deal, Ledger, Settings } from "../types";
import { Setup } from "./Setup";

type Open = { sheet: "deal"; deal: Deal | null } | { sheet: "check" | "settings" | "report" } | null;
type Filter = BoxFilter | "gone" | null;

const HEADINGS: Record<BoxFilter | "gone", string> = {
  paid: "Paid", owed: "Owed", short: "Short", working: "Still working", gone: "Lost and skated",
};
const EMPTY: Record<BoxFilter | "gone", string> = {
  paid: "No paid deals yet. Use Check my pay when your check comes in.",
  owed: "Nothing owed right now.",
  short: "Nothing short. Every checked deal paid in full.",
  working: "No deals in the works. Log a customer as soon as you’re working them, so the time is on record.",
  gone: "None.",
};

function groupByMonth(deals: Deal[]): [string, Deal[]][] {
  const sorted = [...deals].sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt.localeCompare(a.loggedAt));
  const months = [...new Set(sorted.map((deal) => deal.date.slice(0, 7)))];
  return months.map((month) => [month, sorted.filter((deal) => deal.date.startsWith(month))]);
}

function DealList({ ledger, settings, today, filter, onFilter, onOpen, onReport }: {
  ledger: Ledger; settings: Settings; today: string; filter: Filter;
  onFilter: (filter: Filter) => void; onOpen: (deal: Deal) => void; onReport: () => void;
}): JSX.Element {
  const { plans } = settings;
  const isGone = (deal: Deal): boolean => deal.stage === "lost" || deal.stage === "skated";
  const gone = ledger.deals.filter(isGone);
  const shown = ledger.deals.filter((deal) => {
    if (filter === "gone") return isGone(deal);
    if (!filter) return !isGone(deal);
    const status = payStatus(deal, plans);
    return status === filter || (filter === "owed" && status === "blank");
  });
  return (
    <section aria-label="Deals">
      <div className="list-head">
        <h2>{filter ? HEADINGS[filter] : "Deals"}</h2>
        {filter && <button type="button" className="text-button" onClick={() => onFilter(null)}>Show all</button>}
      </div>
      {filter === "short" && shown.length > 0 && (
        <button type="button" className="button wide" onClick={onReport}>Make a report for the office</button>
      )}
      {shown.length === 0 && (
        <div className="empty"><p>{filter ? EMPTY[filter] : "No deals yet. Log a customer as soon as you’re working them, so the time is on record."}</p></div>
      )}
      {groupByMonth(shown).map(([month, deals]) => (
        <div key={month}>
          <h3 className="month">{formatMonth(month, today)}</h3>
          <ul className="deals">{deals.map((deal) => <DealRow key={deal.id} deal={deal} plans={plans} today={today} onOpen={onOpen} />)}</ul>
        </div>
      ))}
      {!filter && gone.length > 0 && (
        <button type="button" className="text-button" onClick={() => onFilter("gone")}>Lost and skated ({gone.length})</button>
      )}
    </section>
  );
}

export default function Home({ ledger, onSignOut }: { ledger: Ledger; onSignOut: () => void }): JSX.Element {
  const [open, setOpen] = useState<Open>(null);
  const [filter, setFilter] = useState<Filter>(null);
  const { toasts, show } = useToast();
  const saveDeals = useSaveDeals();
  const deleteDeal = useDeleteDeal();
  const saveSettings = useSaveSettings();
  const deleteAll = useDeleteAll();
  const importBackup = useImport();

  const today = toUserTz();
  const { deals, settings } = ledger;
  const plans = settings?.plans;
  const totals = useMemo(() => getTotals(deals, plans ?? [], today), [deals, plans, today]);
  const openDeal = useCallback((deal: Deal) => setOpen({ sheet: "deal", deal }), []);

  const mutations = [saveDeals, deleteDeal, saveSettings, deleteAll, importBackup];
  const isSaving = mutations.some((m) => m.isPending);
  const error = mutations.find((m) => m.error)?.error?.message ?? null;
  // Leaving mid-save would hide a failure, so the sheet stays until there is an answer.
  const openSheet = (next: Open): void => {
    if (isSaving) return;
    mutations.forEach((m) => m.reset());
    setOpen(next);
  };
  const finish = (message: string) => ({ onSuccess: () => { setOpen(null); show(message, "success"); } });

  const copy = async (text: string): Promise<void> => {
    try { await navigator.clipboard.writeText(text); show("Copied", "success"); }
    catch { show("Couldn’t copy. Select the text instead.", "error"); }
  };

  if (!settings) {
    return <Setup today={today} isSaving={isSaving} error={error} onSave={(next) => saveSettings.mutate(next, finish("Pay plan saved"))} />;
  }

  const common = { today, isSaving, error, onClose: () => openSheet(null) };
  return (
    <>
      <main className="page">
        <header className="topbar">
          <h1 className="wordmark">Sales Quest</h1>
          <button type="button" className="icon-button" aria-label="Settings" onClick={() => openSheet({ sheet: "settings" })}><Gear size={22} /></button>
        </header>
        <div className="columns">
          <div className="summary">
            <FourSquare totals={totals} month={formatMonth(today, today)} filter={filter === "gone" ? null : filter} onFilter={setFilter} />
            <div className="actions"><div className="actions-inner">
              <button type="button" className="button" onClick={() => openSheet({ sheet: "check" })}>Check my pay</button>
              <button type="button" className="button solid" onClick={() => openSheet({ sheet: "deal", deal: null })}>Log a deal</button>
            </div></div>
          </div>
          <DealList ledger={ledger} settings={settings} today={today} filter={filter} onFilter={setFilter}
            onOpen={openDeal} onReport={() => openSheet({ sheet: "report" })} />
        </div>
      </main>

      {open?.sheet === "deal" && (
        <DealForm key={open.deal?.id ?? "new"} {...common} deal={open.deal} plans={settings.plans} onCopy={(text) => void copy(text)}
          onSave={(deal) => saveDeals.mutate([deal], finish("Saved"))} onDelete={(id) => deleteDeal.mutate(id, finish("Deleted"))} />
      )}
      {open?.sheet === "check" && (
        <PayCheck {...common} deals={deals} settings={settings} onSave={(paid) => saveDeals.mutate(paid, finish("Check saved"))} />
      )}
      {open?.sheet === "settings" && (
        <SettingsSheet {...common} ledger={ledger} settings={settings} onSignOut={onSignOut}
          onSave={(next) => saveSettings.mutate(next, finish("Pay plan saved"))}
          onImport={(next) => importBackup.mutate(next, finish(`Brought in ${plural(next.deals.length, "deal")}`))}
          onDeleteAll={() => deleteAll.mutate(undefined, finish("Everything deleted"))} />
      )}
      {open?.sheet === "report" && (
        <ReportSheet text={shortReport(deals, settings.plans, today)} onClose={() => openSheet(null)} onCopy={(text) => void copy(text)} />
      )}
      <ToastContainer toasts={toasts} />
    </>
  );
}
