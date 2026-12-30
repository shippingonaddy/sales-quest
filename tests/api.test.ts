import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import app from "../server/api/sales-quest";
import { createFileStore } from "../server/lib/file-store";
import { ConflictError, setStore, storageFolder, versionTag, type LedgerStore } from "../server/lib/repository";
import type { DealInput, Ledger } from "../server/lib/types";

process.env.APP_PASSCODE = "test-only-passcode";
const root = mkdtempSync(join(tmpdir(), "sq-"));
let store: LedgerStore;
let run = 0;
let ip = 0;

beforeEach(() => { store = createFileStore(join(root, String(run++))); setStore(store); });
afterAll(() => rmSync(root, { recursive: true, force: true }));

const deal = (over: Partial<DealInput> = {}): DealInput => ({
  id: "a", rev: 0, kind: "deal", stage: "working", date: "2026-12-10", label: "JR", stockNumber: "", vehicle: "",
  downPayment: 0, frontGross: 0, backGross: 0, split: false, expectedOverride: null, payments: [], notes: "", ...over,
});
const post = (action: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> =>
  Promise.resolve(app.request(`/?action=${action}`, {
    method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json", ...headers },
  }));
async function cookie(): Promise<string> {
  const res = await post("sign_in", { passcode: "test-only-passcode" }, { "x-real-ip": `ok-${ip++}` });
  return res.headers.get("set-cookie")?.split(";")[0] ?? "";
}
const ledgerOf = async (res: Response): Promise<Ledger> => ((await res.json()) as { data: Ledger }).data;

describe("passcode", () => {
  test("nothing opens without it", async () => {
    expect((await app.request("/")).status).toBe(401);
    for (const action of ["save_deals", "delete_deal", "save_settings", "delete_all", "nope"]) {
      expect((await post(action, {})).status).toBe(401);
    }
  });
  test("wrong passcode gives no hint", async () => {
    const res = await post("sign_in", { passcode: "wrong" }, { "x-real-ip": "w" });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ success: false, error: "That didn’t work." });
    expect(res.headers.get("set-cookie")).toBeNull();
  });
  test("locks after eight misses, even with the right one", async () => {
    const who = { "x-real-ip": "guesser" };
    for (let i = 0; i < 8; i++) await post("sign_in", { passcode: `no${i}` }, who);
    expect((await post("sign_in", { passcode: "test-only-passcode" }, who)).status).toBe(429);
  });
  test("a burst of guesses cannot slip past the lock", async () => {
    const burst = await Promise.all(Array.from({ length: 40 }, (_, i) =>
      post("sign_in", { passcode: `burst${i}` }, { "x-real-ip": "burst" })));
    expect(burst.filter((res) => res.status === 401)).toHaveLength(8);
    expect(burst.filter((res) => res.status === 429)).toHaveLength(32);
  });
  test("cookie is hidden from scripts and cannot be edited", async () => {
    const res = await post("sign_in", { passcode: "test-only-passcode" }, { "x-real-ip": "c" });
    expect(res.headers.get("set-cookie")).toMatch(/HttpOnly/);
    expect(res.headers.get("set-cookie")).toMatch(/SameSite=Strict/);
    const good = await cookie();
    expect((await app.request("/", { headers: { cookie: good } })).status).toBe(200);
    const later = good.replace(/=(\d+)/, (_, n: string) => `=${Number(n) + 999}`);
    expect((await app.request("/", { headers: { cookie: later } })).status).toBe(401);
  });
  test("other websites are refused", async () => {
    const res = await post("save_deals", { deals: [deal()] }, { cookie: await cookie(), "Sec-Fetch-Site": "cross-site" });
    expect(res.status).toBe(403);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });
});

describe("deals", () => {
  test("server sets log time and history; the client cannot fake them", async () => {
    const headers = { cookie: await cookie() };
    const fake = { ...deal(), loggedAt: "2001-01-01T00:00:00Z", history: [{ at: "2001", text: "fake" }] };
    const first = (await ledgerOf(await post("save_deals", { deals: [fake] }, headers))).deals[0]!;
    expect(first.loggedAt.startsWith("2001")).toBe(false);
    expect(first.history.map((h) => h.text)).toEqual(["Logged as Working"]);

    const sold = deal({ rev: 1, stage: "sold", frontGross: 1200, payments: [{ amount: 0, date: "2026-12-20" }] });
    const second = (await ledgerOf(await post("save_deals", { deals: [sold] }, headers))).deals[0]!;
    expect(second.loggedAt).toBe(first.loggedAt);
    expect(second.history.map((h) => h.text)).toEqual([
      "Logged as Working", "Stage: Working to Sold", "Front gross: $0 to $1,200", "Missing from check on Dec 20, 2026",
    ]);
  });
  test("refuses sensitive numbers and bad dates", async () => {
    const headers = { cookie: await cookie() };
    for (const bad of [deal({ notes: "ssn 123-45-6789" }), deal({ label: "4111 1111 1111 1111" }), deal({ date: "2026-02-31" }), deal({ label: "  " })]) {
      expect((await post("save_deals", { deals: [bad] }, headers)).status).toBe(400);
    }
    expect((await store.read()).ledger.deals).toHaveLength(0);
  });
  test("two devices saving at once both keep their deals", async () => {
    const headers = { cookie: await cookie() };
    let interrupted = false;
    setStore({
      ...store,
      write: async (ledger, etag) => {
        if (!interrupted) { interrupted = true; await store.write({ ...ledger, deals: [{ ...ledger.deals[0]!, id: "phone" }] }, etag); throw new ConflictError(); }
        await store.write(ledger, etag);
      },
    });
    const saved = await ledgerOf(await post("save_deals", { deals: [deal({ id: "laptop" })] }, headers));
    expect(saved.deals.map((d) => d.id).sort()).toEqual(["laptop", "phone"]);
  });
  test("a stale phone cannot erase a payment", async () => {
    const headers = { cookie: await cookie() };
    await post("save_deals", { deals: [deal({ stage: "sold", frontGross: 1000 })] }, headers);
    const paid = deal({ rev: 1, stage: "sold", frontGross: 1000, payments: [{ amount: 150, date: "2026-12-20" }] });
    expect((await post("save_deals", { deals: [paid] }, headers)).status).toBe(200);
    const stale = await post("save_deals", { deals: [deal({ rev: 1, stage: "sold", frontGross: 1000, notes: "hi" }), deal({ id: "new" })] }, headers);
    expect(stale.status).toBe(409);
    const { deals } = (await store.read()).ledger;
    expect(deals.map((d) => [d.id, d.payments.length])).toEqual([["a", 1]]);
  });
  test("a stale phone cannot bring back a deleted deal", async () => {
    const headers = { cookie: await cookie() };
    await post("save_deals", { deals: [deal()] }, headers);
    await post("delete_deal", { id: "a" }, headers);
    expect((await post("save_deals", { deals: [deal({ rev: 1 })] }, headers)).status).toBe(409);
    expect((await store.read()).ledger.deals).toEqual([]);
  });
  test("trying again after a lost reply saves once", async () => {
    const headers = { cookie: await cookie() };
    await post("save_deals", { deals: [deal()] }, headers);
    const again = await ledgerOf(await post("save_deals", { deals: [deal()] }, headers));
    expect(again.deals).toHaveLength(1);
    expect(again.deals[0]!.history).toHaveLength(1);
  });
  test("a backup restores deals and plans, and names the bad row", async () => {
    const headers = { cookie: await cookie() };
    const settings = {
      plans: [{ from: "2026-01-01", type: "flat", flatAmount: 200, flatBase: 0, downPercent: 0, frontendPercent: 0, backendPercent: 0, minimum: 0 }],
      payPeriod: "monthly", periodStart: "2026-01-01",
    };
    const good = await ledgerOf(await post("import", { deals: [deal({ rev: 7 })], settings }, headers));
    expect([good.deals.length, good.settings?.plans[0]?.flatAmount]).toEqual([1, 200]);
    const bad = await post("import", { deals: [deal(), deal({ id: "b", notes: "4111 1111 1111 1111" })], settings: null }, headers);
    expect(((await bad.json()) as { error: string }).error).toStartWith("Deal 2: That looks like a card number");
  });
  test("a failed read never overwrites saved deals", async () => {
    const headers = { cookie: await cookie() };
    await post("save_deals", { deals: [deal()] }, headers);
    setStore({ ...store, read: () => Promise.reject(new Error("storage down: /secret/path")) });
    for (const res of [await app.request("/", { headers }), await post("save_deals", { deals: [deal({ id: "b" })] }, headers)]) {
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain("secret");
    }
    expect((await store.read()).ledger.deals.map((d) => d.id)).toEqual(["a"]);
  });
  test("delete one, then everything", async () => {
    const headers = { cookie: await cookie() };
    await post("save_deals", { deals: [deal(), deal({ id: "b" })] }, headers);
    expect((await ledgerOf(await post("delete_deal", { id: "a" }, headers))).deals.map((d) => d.id)).toEqual(["b"]);
    expect((await ledgerOf(await post("delete_all", {}, headers))).deals).toEqual([]);
    expect((await store.read()).etag).toBeNull();
  });
  test("previews never share a folder with the live records", () => {
    expect(storageFolder("preview")).toBe("sales-quest-preview/");
    for (const live of ["production", "development", undefined]) expect(storageFolder(live)).toBe("sales-quest/");
  });
  test("a compressed file's version tag still works for the next save", () => {
    expect(versionTag('W/"abc"')).toBe('"abc"');
    expect(versionTag('"abc"')).toBe('"abc"');
  });
});

describe("theme", () => {
  const plan = { from: "2000-01-01", type: "flat", flatAmount: 100, flatBase: 0, downPercent: 0, frontendPercent: 0, backendPercent: 0, minimum: 0 };
  const saved = { plans: [plan], payPeriod: "monthly", periodStart: "2026-01-01" };
  const send = async (action: string, body: unknown): Promise<Response> => post(action, body, { cookie: await cookie() });
  const themeAfterSaving = async (settings: unknown): Promise<string | undefined> =>
    (await ledgerOf(await send("save_settings", settings))).settings?.theme;

  test("is remembered, and leaves the pay plan alone", async () => {
    await send("save_settings", { ...saved, plans: [{ ...plan, flatAmount: 250 }] });
    const { settings } = await ledgerOf(await send("save_theme", { theme: "ember" }));
    expect([settings?.theme, settings?.plans[0]?.flatAmount]).toEqual(["ember", 250]);
  });
  test("cannot be saved before there is a pay plan", async () =>
    expect((await ledgerOf(await send("save_theme", { theme: "calm" }))).settings).toBeNull());
  test("only known themes are accepted", async () => expect((await send("save_theme", { theme: "nope" })).status).toBe(400));
  test("needs the passcode", async () => expect((await post("save_theme", { theme: "calm" })).status).toBe(401));
  test("settings saved before themes existed still load", async () => expect(await themeAfterSaving(saved)).toBeUndefined());
  test("a theme that no longer exists never locks you out", async () =>
    expect(await themeAfterSaving({ ...saved, theme: "retired" })).toBeUndefined());
});
