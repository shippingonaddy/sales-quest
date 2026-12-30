// ─── Shared types ─────────────────────────────────────────────────────────────
// The server's Zod schemas are the single source of truth. Type-only, so none
// of the validation code ships to the browser.

export type {
  PayPlan, Payment, HistoryEntry, DealInput, Deal, Settings, Ledger, ThemeId,
} from "../../server/lib/types";

export type ToastVariant = "success" | "error" | "info";
export interface Toast { id: number; message: string; variant: ToastVariant; }
