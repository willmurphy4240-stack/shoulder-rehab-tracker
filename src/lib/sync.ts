import Dexie, { liveQuery, type EntityTable } from "dexie";
import type { RehabDB } from "./db";
import { mergeIntoDevice, sameSnapshot, SNAPSHOT_VERSION, takeSnapshot, type Snapshot } from "./snapshot";

export interface Remote {
  latestRev(): Promise<number>;
  read(rev: number): Promise<Snapshot>;
  /** False when another device already saved this version number */
  push(rev: number, data: Snapshot): Promise<boolean>;
}

interface Agreed {
  id: string;
  rev: number;
  data: Snapshot;
}

/** What each account and this device last agreed on. Kept apart from the tracker's own database. */
export class SyncDB extends Dexie {
  agreed!: EntityTable<Agreed, "id">;
  constructor(name = "shoulder-rehab-sync") {
    super(name);
    this.version(1).stores({ agreed: "id" });
  }
}

export class NeedsUpdate extends Error {}

/** Brings the device and the cloud together. Returns whether the device changed. */
export async function syncOnce(db: RehabDB, state: SyncDB, userId: string, remote: Remote): Promise<boolean> {
  let changed = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const agreed = await state.agreed.get(userId);
    const rev = await remote.latestRev();
    const cloud = rev === 0 ? null : agreed?.rev === rev ? agreed.data : await remote.read(rev);
    if (cloud && cloud.v > SNAPSHOT_VERSION) throw new NeedsUpdate();
    const result = await mergeIntoDevice(db, agreed?.data ?? null, cloud);
    changed ||= result.changed;
    const upToDate = cloud !== null && sameSnapshot(result.merged, cloud);
    if (upToDate || (await remote.push(rev + 1, result.merged))) {
      await state.agreed.put({ id: userId, rev: upToDate ? rev : rev + 1, data: result.merged });
      return changed;
    }
  }
  throw new Error("Another device kept saving");
}

/** Calls back whenever anything in the tracker changes. */
export function watch(db: RehabDB, onChange: () => void): () => void {
  let first = true;
  const sub = liveQuery(() => takeSnapshot(db)).subscribe({
    next: () => {
      if (!first) onChange();
      first = false;
    },
    error: () => {},
  });
  return () => sub.unsubscribe();
}
