import {
  BlobPreconditionFailedError, del, get, list, put,
} from "@vercel/blob";
import { EMPTY_LEDGER, LedgerSchema, type Ledger } from "./types";

// ─── Storage contract ─────────────────────────────────────────────────────────

export interface StoredLedger { ledger: Ledger; etag: string | null; }

export interface LedgerStore {
  /** Returns an empty ledger ONLY when nothing was ever saved. Failures throw. */
  read(): Promise<StoredLedger>;
  /** Throws ConflictError when the saved copy changed since `etag` was read. */
  write(ledger: Ledger, etag: string | null): Promise<void>;
  /** Keeps the day's first copy, so a bad save can be undone. */
  backup(ledger: Ledger, day: string): Promise<void>;
  clear(): Promise<void>;
}

export class ConflictError extends Error {
  constructor() { super("The saved copy changed during the update"); }
}

// ─── Vercel Blob (private store) ──────────────────────────────────────────────

/**
 * Previews share the store with the live site, so they save in their own folder.
 * Anything not clearly a preview uses the live folder, so real records never move.
 */
export function storageFolder(environment: string | undefined): string {
  return environment === "preview" ? "sales-quest-preview/" : "sales-quest/";
}

const FOLDER = storageFolder(process.env.VERCEL_ENV);
const LEDGER_PATH = `${FOLDER}ledger.json`;
const BACKUP_PREFIX = `${FOLDER}backups/`;
const BACKUP_DAYS = 30;
const JSON_TYPE = "application/json";

/**
 * Past about 1 KB the file arrives compressed and its version tag gains a "W/" mark.
 * The storage API refuses a marked tag, which would block every later save.
 */
export function versionTag(etag: string): string {
  return etag.replace(/^W\//, "");
}

export const blobStore: LedgerStore = {
  async read() {
    const result = await get(LEDGER_PATH, { access: "private", useCache: false });
    if (result === null) return { ledger: EMPTY_LEDGER, etag: null };
    if (result.statusCode !== 200) throw new Error(`Ledger read returned ${result.statusCode}`);
    const ledger = LedgerSchema.parse(await new Response(result.stream).json());
    return { ledger, etag: versionTag(result.blob.etag) };
  },

  async write(ledger, etag) {
    const body = JSON.stringify(ledger);
    try {
      // With no etag this is the first save: refuse to replace an existing file.
      await put(LEDGER_PATH, body, etag
        ? { access: "private", contentType: JSON_TYPE, allowOverwrite: true, ifMatch: etag }
        : { access: "private", contentType: JSON_TYPE, allowOverwrite: false });
    } catch (error) {
      if (error instanceof BlobPreconditionFailedError) throw new ConflictError();
      if (!etag && (await this.read()).etag) throw new ConflictError();
      throw error;
    }
  },

  async backup(ledger, day) {
    try {
      await put(`${BACKUP_PREFIX}${day}.json`, JSON.stringify(ledger), {
        access: "private", contentType: JSON_TYPE, allowOverwrite: false, ttlDays: BACKUP_DAYS,
      });
    } catch (error) {
      // Today's first copy is already there, which is the one to keep.
      if (!(error instanceof Error && error.message.includes("already exists"))) throw error;
    }
  },

  async clear() {
    const { blobs } = await list({ prefix: FOLDER });
    if (blobs.length > 0) await del(blobs.map((blob) => blob.pathname));
  },
};

// ─── Active store ─────────────────────────────────────────────────────────────

let activeStore: LedgerStore = blobStore;

/** Local development and tests swap in a different store. */
export function setStore(store: LedgerStore): void { activeStore = store; }

export async function readLedger(): Promise<Ledger> {
  return (await activeStore.read()).ledger;
}

const MAX_ATTEMPTS = 4;

/** Read, change, save. Starts over if another device saved in between. */
export async function updateLedger(change: (ledger: Ledger) => Ledger, day: string): Promise<Ledger> {
  for (let attempt = 1; ; attempt++) {
    const { ledger, etag } = await activeStore.read();
    const next = change(ledger);
    try {
      await activeStore.write(next, etag);
      if (etag) await keepBackup(ledger, day);
      return next;
    } catch (error) {
      if (!(error instanceof ConflictError) || attempt === MAX_ATTEMPTS) throw error;
    }
  }
}

export async function clearLedger(): Promise<void> { await activeStore.clear(); }

async function keepBackup(ledger: Ledger, day: string): Promise<void> {
  try {
    await activeStore.backup(ledger, day);
  } catch (error) {
    // The save itself worked, so a missed backup must not report a failure.
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(JSON.stringify({ level: "error", message: "Backup failed", context: message }));
  }
}
