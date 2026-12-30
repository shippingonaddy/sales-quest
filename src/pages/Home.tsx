import { useCallback, useEffect, useMemo, useState } from "react";
import { Palette, Plus, Settings as Gear } from "lucide-react";
import { Background } from "../components/Background";
import { DealForm } from "../components/DealForm";
import { DealLog } from "../components/DealLog";
import { LevelPanel } from "../components/LevelPanel";
import { PayCheck } from "../components/PayCheck";
import { ReportSheet } from "../components/ReportSheet";
import { RewardsSheet } from "../components/RewardsSheet";
import { SettingsSheet } from "../components/SettingsSheet";
import { StatPanels } from "../components/StatPanels";
import { ThemeSheet } from "../components/ThemeSheet";
import { ToastContainer } from "../components/ToastContainer";
import { WinMoment } from "../components/WinMoment";
import { Wordmark } from "../components/Wordmark";
import { useDeleteAll, useDeleteDeal, useImport, useSaveDeals, useSaveSettings, useSaveTheme } from "../hooks/useSalesMutations";
import { useToast } from "../hooks/useToast";
import { getTotals } from "../lib/commission";
import { toUserTz } from "../lib/date";
import { formatMoney, plural } from "../lib/format";
import { getProgress, getStats, getWin, saleXp, type Win } from "../lib/progress";
import { shortReport } from "../lib/report";
import { applyTheme, DEFAULT_THEME, getTheme } from "../lib/theme";
import type { Deal, DealInput, Ledger, ThemeId } from "../types";
import { Setup } from "./Setup";

type Open = { sheet: "deal"; deal: Deal | null } | { sheet: "check" | "settings" | "report" | "rewards" | "themes" } | null;

function Header({ onThemes, onSettings }: { onThemes: () => void; onSettings: () => void }): JSX.Element {
  return (
    <header className="topbar">
      <Wordmark />
      <div className="topbar-tools">
        <button type="button" className="icon-button" aria-label="Themes" title="Themes" onClick={onThemes}><Palette size={22} /></button>
        <button type="button" className="icon-button" aria-label="Settings" title="Settings" onClick={onSettings}><Gear size={22} /></button>
      </div>
    </header>
  );
}

export default function Home({ ledger, onSignOut }: { ledger: Ledger; onSignOut: () => void }): JSX.Element {
  const [open, setOpen] = useState<Open>(null);
  const [win, setWin] = useState<Win | null>(null);
  const [burst, setBurst] = useState(0);
  const [trying, setTrying] = useState<ThemeId | null>(null);
  const { toasts, show } = useToast();
  const saveDeals = useSaveDeals();
  const deleteDeal = useDeleteDeal();
  const saveSettings = useSaveSettings();
  const saveTheme = useSaveTheme();
  const deleteAll = useDeleteAll();
  const importBackup = useImport();

  const today = toUserTz();
  const { deals, settings } = ledger;
  const plans = settings?.plans;
  const progress = useMemo(() => getProgress(deals, today), [deals, today]);
  const stats = useMemo(() => getStats(deals, plans ?? [], today), [deals, plans, today]);
  const { short } = useMemo(() => getTotals(deals, plans ?? [], today), [deals, plans, today]);
  const openDeal = useCallback((deal: Deal) => setOpen({ sheet: "deal", deal }), []);
  const closeWin = useCallback(() => setWin(null), []);

  const saved = settings?.theme ?? DEFAULT_THEME;
  const theme = getTheme(trying ?? saved);
  useEffect(() => applyTheme(theme), [theme]);

  const mutations = [saveDeals, deleteDeal, saveSettings, saveTheme, deleteAll, importBackup];
  const isSaving = mutations.some((m) => m.isPending);
  const error = mutations.find((m) => m.error)?.error?.message ?? null;
  // Leaving mid-save would hide a failure, so the sheet stays until there is an answer.
  const openSheet = (next: Open): void => {
    if (isSaving) return;
    mutations.forEach((m) => m.reset());
    setTrying(null);
    setOpen(next);
  };
  const finish = (message: string) => ({ onSuccess: () => { setOpen(null); show(message, "success"); } });

  const saveDeal = (deal: DealInput, opened: Deal | null): void => saveDeals.mutate([deal], {
    onSuccess: (after) => {
      setOpen(null);
      // Compared with the reply, so sales another device logged are not credited here.
      const before = after.deals.flatMap((saved) => (saved.id !== deal.id ? [saved] : opened ? [opened] : []));
      const earned = getWin(before, after.deals, after.settings?.plans ?? [], today);
      if (!earned) { show("Saved", "success"); return; }
      setWin(earned);
      setBurst((count) => count + 1);
    },
  });

  const pickTheme = (next: ThemeId, isOpen: boolean): void => {
    if (!settings || isSaving) return;
    setTrying(next);
    if (isOpen && next !== saved) saveTheme.mutate(next, { onError: () => setTrying(null) });
  };

  const wearUnlocked = (next: ThemeId): void => {
    closeWin();
    setTrying(next);
    // No sheet is open to show a failure, so say it here and leave nothing behind.
    saveTheme.mutate(next, { onError: (failure) => { setTrying(null); show(failure.message, "error"); saveTheme.reset(); } });
  };

  const copy = async (text: string): Promise<void> => {
    try { await navigator.clipboard.writeText(text); show("Copied", "success"); }
    catch { show("Couldn’t copy. Select the text instead.", "error"); }
  };

  if (!settings) {
    return <><Background theme={theme} /><Setup today={today} isSaving={isSaving} error={error} onSave={(next) => saveSettings.mutate(next, finish("Pay plan saved"))} /></>;
  }

  const common = { today, isSaving, error, onClose: () => openSheet(null) };
  return (
    <>
      <Background theme={theme} burst={burst} />
      <main className="page">
        <Header onThemes={() => openSheet({ sheet: "themes" })} onSettings={() => openSheet({ sheet: "settings" })} />
        <div className="columns">
          <div className="deck">
            <LevelPanel progress={progress} onOpen={() => openSheet({ sheet: "rewards" })} />
            <StatPanels stats={stats} progress={progress} today={today} />
            {short > 0 && (
              <button type="button" className="panel short" data-tone="alert" onClick={() => openSheet({ sheet: "report" })}>
                <strong>You’re short {formatMoney(short)}</strong><span>See report</span>
              </button>
            )}
            <div className="dock">
              <button type="button" className="button solid launch" onClick={() => openSheet({ sheet: "deal", deal: null })}>
                <Plus size={22} aria-hidden="true" /> Log a sale <span className="launch-xp">+{saleXp(false)} XP</span>
              </button>
            </div>
            <button type="button" className="text-button" onClick={() => openSheet({ sheet: "check" })}>Got paid? Check your pay</button>
          </div>
          <DealLog deals={deals} plans={settings.plans} today={today} onOpen={openDeal} />
        </div>
      </main>

      {open?.sheet === "deal" && (
        <DealForm key={open.deal?.id ?? "new"} {...common} deal={open.deal} plans={settings.plans} onCopy={(text) => void copy(text)}
          onSave={(deal) => saveDeal(deal, open.deal)} onDelete={(id) => deleteDeal.mutate(id, finish("Deleted"))} />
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
      {open?.sheet === "rewards" && (
        <RewardsSheet progress={progress} onClose={() => openSheet(null)} onThemes={() => openSheet({ sheet: "themes" })} />
      )}
      {open?.sheet === "themes" && (
        <ThemeSheet open={progress.themes} saved={saved} shown={theme.id} error={error} onPick={pickTheme} onClose={() => openSheet(null)} />
      )}
      <WinMoment win={win} count={burst} onClose={closeWin} onUseTheme={wearUnlocked} />
      <ToastContainer toasts={toasts} />
    </>
  );
}
