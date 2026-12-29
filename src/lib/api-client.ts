// ─── API client ───────────────────────────────────────────────────────────────

import { API_ENDPOINT } from "./constants";
import type { DealInput, Ledger, Settings } from "../types";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

interface ApiReply { success: boolean; data?: Ledger; error?: string; }

async function request(url: string, init?: RequestInit): Promise<ApiReply> {
  let response: Response;
  try {
    response = await fetch(url, { credentials: "same-origin", ...init });
  } catch {
    throw new ApiError("No connection. Nothing was saved.", 0);
  }
  const reply = (await response.json().catch(() => null)) as ApiReply | null;
  if (!response.ok || !reply?.success) {
    throw new ApiError(reply?.error ?? "The server had a problem. Try again.", response.status);
  }
  return reply;
}

const post = (action: string, body: unknown = {}): Promise<ApiReply> =>
  request(`${API_ENDPOINT}?action=${action}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });

async function ledgerFrom(reply: Promise<ApiReply>): Promise<Ledger> {
  const { data } = await reply;
  if (!data) throw new ApiError("The server sent nothing back. Try again.", 500);
  return data;
}

export const fetchLedger = (): Promise<Ledger> => ledgerFrom(request(API_ENDPOINT));
export const saveDeals = (deals: DealInput[]): Promise<Ledger> => ledgerFrom(post("save_deals", { deals }));
export const deleteDeal = (id: string): Promise<Ledger> => ledgerFrom(post("delete_deal", { id }));
export const saveSettings = (settings: Settings): Promise<Ledger> => ledgerFrom(post("save_settings", settings));
export const deleteAll = (): Promise<Ledger> => ledgerFrom(post("delete_all"));
export const signIn = async (passcode: string): Promise<void> => { await post("sign_in", { passcode }); };
export const signOut = async (): Promise<void> => { await post("sign_out"); };
