import { z } from "zod";
import { findSensitive } from "../../src/lib/sensitive";

// ─── Field helpers ────────────────────────────────────────────────────────────

const DateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a real date")
  .refine((value) => {
    const parsed = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed) && new Date(parsed).toISOString().startsWith(value);
  }, "Use a real date");

const MAX_MONEY = 1_000_000;
const Money = z.number().finite().min(0).max(MAX_MONEY);
// Front and back gross can go negative on a loser deal.
const SignedMoney = z.number().finite().min(-MAX_MONEY).max(MAX_MONEY);
const Percent = z.number().finite().min(0).max(100);

const safeText = (max: number) =>
  z.string().trim().max(max).superRefine((value, ctx) => {
    const found = findSensitive(value);
    if (found) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `That looks like a ${found}. Take it out before saving.`,
      });
    }
  });

// ─── Domain schemas ───────────────────────────────────────────────────────────

export const PayPlanSchema = z.object({
  from: DateString,
  type: z.enum(["flat", "flat_plus_down", "front_back_percent"]),
  flatAmount: Money,
  flatBase: Money,
  downPercent: Percent,
  frontendPercent: Percent,
  backendPercent: Percent,
  minimum: Money,
});

export const PaymentSchema = z.object({ amount: Money, date: DateString });
export const HistoryEntrySchema = z.object({ at: z.string(), text: z.string() });

/** What a client may send. Log time and history are always set by the server. */
export const DealInputSchema = z.object({
  id: z.string().min(1).max(80),
  /** The version this edit started from. 0 means a new deal. */
  rev: z.number().int().min(0),
  kind: z.enum(["deal", "extra"]),
  stage: z.enum(["working", "sold", "lost", "skated"]),
  date: DateString,
  label: safeText(80).pipe(z.string().min(1, "Add a name or nickname")),
  stockNumber: safeText(50),
  vehicle: safeText(100),
  downPayment: Money,
  frontGross: SignedMoney,
  backGross: SignedMoney,
  split: z.boolean(),
  expectedOverride: Money.nullable(),
  payments: z.array(PaymentSchema).max(50),
  notes: safeText(1000),
});

export const DealSchema = DealInputSchema.extend({
  rev: z.number().int().min(1).default(1),
  // Already checked on the way in, so reading never fails on old text.
  label: z.string(),
  stockNumber: z.string(),
  vehicle: z.string(),
  notes: z.string(),
  loggedAt: z.string(),
  history: z.array(HistoryEntrySchema),
});

export const THEME_IDS = ["nebula", "calm", "daylight", "ember", "cash", "arcade", "gold"] as const;

export const SettingsSchema = z.object({
  plans: z.array(PayPlanSchema).max(50),
  payPeriod: z.enum(["weekly", "biweekly", "semimonthly", "monthly"]),
  periodStart: DateString,
  // Only looks. An unknown name falls back to the default and never blocks a read.
  theme: z.enum(THEME_IDS).optional().catch(undefined),
});

export const LedgerSchema = z.object({
  version: z.literal(1),
  deals: z.array(DealSchema),
  settings: SettingsSchema.nullable(),
});

export const SignInSchema = z.object({ passcode: z.string().min(1).max(200) });
export const SaveDealsSchema = z.object({ deals: z.array(DealInputSchema).min(1).max(1000) });
/** A backup replaces deals it already knows, so versions are not compared. */
export const ImportSchema = SaveDealsSchema.extend({ settings: SettingsSchema.nullable() });
export const SaveThemeSchema = z.object({ theme: z.enum(THEME_IDS) });
export const DeleteDealSchema = z.object({ id: z.string().min(1).max(80) });

export type PayPlan = z.infer<typeof PayPlanSchema>;
export type Payment = z.infer<typeof PaymentSchema>;
export type HistoryEntry = z.infer<typeof HistoryEntrySchema>;
export type DealInput = z.infer<typeof DealInputSchema>;
export type Deal = z.infer<typeof DealSchema>;
export type Settings = z.infer<typeof SettingsSchema>;
export type ThemeId = (typeof THEME_IDS)[number];
export type Ledger = z.infer<typeof LedgerSchema>;

export const EMPTY_LEDGER: Ledger = { version: 1, deals: [], settings: null };
