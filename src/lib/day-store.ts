import { db, type RehabDB } from "./db";

/**
 * Changes made to a single day: its workout, its PT, and its exercise lists.
 * Kept in the database so they reach the person's other devices. The copy in
 * memory lets a page read its choices as it opens.
 */
export interface DayChoice {
  /** "2026-12-28:lower", "2026-12-28:type" */
  key: string;
  value: unknown;
  /** When it was changed; the newest wins between devices */
  at: number;
}

const memory = new Map<string, unknown>();

export const dayStore = {
  get: <T>(key: string): T | null => (memory.get(key) as T | undefined) ?? null,
  set(key: string, value: unknown) {
    memory.set(key, value);
    void db.days.put({ key, value, at: Date.now() }).catch(() => undefined); // only a convenience
  },
};

/** Refreshes the copy in memory. Read inside a live query, so other devices' changes show up. */
export async function loadDays(): Promise<true> {
  for (const d of await db.days.toArray()) memory.set(d.key, d.value);
  return true;
}

const OLD = "day:";
/** Earlier versions kept these in the browser's storage, on one device only. Moves them over once. */
export async function importDays(database: RehabDB, storage: Storage): Promise<void> {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)!).filter((k) => k.startsWith(OLD));
  const found: DayChoice[] = [];
  for (const k of keys) {
    try {
      const value: unknown = JSON.parse(storage.getItem(k)!);
      if (value !== null) found.push({ key: k.slice(OLD.length), value, at: 0 });
    } catch {
      /* not readable, so nothing to move */
    }
  }
  await database.transaction("rw", database.days, async () => {
    const have = new Set(await database.days.toCollection().primaryKeys());
    await database.days.bulkPut(found.filter((d) => !have.has(d.key)));
  });
  for (const k of keys) storage.removeItem(k);
}
