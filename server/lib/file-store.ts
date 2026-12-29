import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ConflictError, type LedgerStore } from "./repository";
import { EMPTY_LEDGER, LedgerSchema } from "./types";

// Local development only. Imported by server/index.ts, never by the deployed API.

async function hash(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Buffer.from(digest).toString("hex");
}

export function createFileStore(folder: string): LedgerStore {
  const file = join(folder, "ledger.json");

  const readText = async (): Promise<string | null> => {
    try {
      return await readFile(file, "utf8");
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "ENOENT") return null;
      throw error;
    }
  };

  return {
    async read() {
      const text = await readText();
      if (text === null) return { ledger: EMPTY_LEDGER, etag: null };
      return { ledger: LedgerSchema.parse(JSON.parse(text)), etag: await hash(text) };
    },
    async write(ledger, etag) {
      const current = await readText();
      if ((current === null ? null : await hash(current)) !== etag) throw new ConflictError();
      await mkdir(folder, { recursive: true });
      await writeFile(`${file}.tmp`, JSON.stringify(ledger));
      await rename(`${file}.tmp`, file);
    },
    async backup(ledger, day) {
      await mkdir(folder, { recursive: true });
      try {
        await writeFile(join(folder, `backup-${day}.json`), JSON.stringify(ledger), { flag: "wx" });
      } catch (error) {
        if (!(error instanceof Error && "code" in error && error.code === "EEXIST")) throw error;
      }
    },
    async clear() { await rm(folder, { recursive: true, force: true }); },
  };
}
