import type { RehabDB } from "./db";
import type { Entry } from "./types";

/**
 * Everything in the tracker, keyed by what it is ("2026-12-21|lower|0") instead
 * of by local id, because two devices give the same id to different records.
 */
type Doc = Record<string, unknown>;
const KINDS = ["settings", "plan", "phases", "clearances", "exercises", "sessions", "checkins", "strength", "milestones", "trainingLogs", "trainingTemplates", "days"] as const;
type Kind = (typeof KINDS)[number];
/** 2 added `days`. An app on 1 would drop them, so it is asked to update instead. */
export const SNAPSHOT_VERSION = 2;
export type Snapshot = { v: number } & Record<Kind, Record<string, Doc>>;

/** JSON with sorted keys, so equal records always compare equal. */
export function canon(value: unknown): string {
  return JSON.stringify(value, (_, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? "null";
}
export const sameSnapshot = (a: unknown, b: unknown) => canon(a) === canon(b);

const KEY_OF: Record<Kind, (d: any) => string> = {
  settings: () => "settings",
  plan: () => "plan",
  phases: (d) => String(d.number),
  clearances: (d) => d.date,
  exercises: (d) => d.name.trim().toLowerCase(),
  sessions: (d) => d.date,
  checkins: (d) => d.date,
  strength: (d) => d.date,
  milestones: (d) => d.label,
  trainingLogs: (d) => `${d.date}|${d.type}`,
  trainingTemplates: (d) => `${d.type}|${d.name}`,
  days: (d) => d.key,
};
/** Tables whose own key already identifies the record */
const NATURAL: Kind[] = ["settings", "plan", "phases", "checkins", "days"];
/** Lists for one saved record use this device's id for it, which means nothing elsewhere. */
const ownId = (kind: Kind, row: any) => kind === "days" && /:(log|pt)-/.test(row.key);
export const SYNC_TABLES = [...KINDS, "entries"] as const;

/** Reads one table, giving repeats of a key a number. Example data stays on the device. */
async function keyed(db: RehabDB, kind: Kind): Promise<Map<string, any>> {
  const out = new Map<string, any>();
  const seen = new Map<string, number>();
  for (const row of await db.table(kind).toArray()) {
    if (row.demo || ownId(kind, row)) continue;
    const key = KEY_OF[kind](row);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    out.set(NATURAL.includes(kind) ? key : `${key}|${n}`, row);
  }
  return out;
}

async function readAll(db: RehabDB) {
  const rows = {} as Record<Kind, Map<string, any>>;
  for (const kind of KINDS) rows[kind] = await keyed(db, kind);
  const bySession = new Map<number, Entry[]>();
  for (const e of await db.entries.toArray()) bySession.set(e.sessionId, [...(bySession.get(e.sessionId) ?? []), e]);
  const exerciseKey = new Map([...rows.exercises].map(([key, e]) => [e.id, key]));
  const snapshot = { v: SNAPSHOT_VERSION } as Snapshot;
  for (const kind of KINDS)
    snapshot[kind] = Object.fromEntries(
      [...rows[kind]].map(([key, row]) => {
        const doc = { ...row };
        if (!NATURAL.includes(kind)) delete doc.id;
        if (kind === "sessions")
          doc.entries = (bySession.get(row.id) ?? []).map(({ id: _id, sessionId: _s, exerciseId, ...e }) => ({ ...e, exercise: exerciseKey.get(exerciseId) ?? `exercise ${exerciseId}|0` }));
        return [key, JSON.parse(JSON.stringify(doc))];
      }),
    );
  return { rows, snapshot };
}

export const takeSnapshot = (db: RehabDB): Promise<Snapshot> => db.transaction("r", [...SYNC_TABLES], async () => (await readAll(db)).snapshot);

const RECORDS: Kind[] = ["sessions", "checkins", "strength", "trainingLogs"];

const setCount = (e: any) => e.setList?.length ?? e.sets ?? 0;
/** Every exercise from both; when both have one, the version with more sets. */
function mergeExercises(a: any[] = [], b: any[] = [], name: string): any[] {
  const rest = [...b];
  const merged = a.map((x) => {
    const i = rest.findIndex((y) => String(y[name]).toLowerCase() === String(x[name]).toLowerCase());
    if (i < 0) return x;
    const [y] = rest.splice(i, 1);
    return setCount(y) > setCount(x) ? { ...x, ...y } : { ...y, ...x };
  });
  return [...merged, ...rest];
}

/** One record changed on two devices. */
function mergeDoc(kind: Kind, local: any, cloud: any, known: boolean): Doc {
  if (kind === "trainingLogs" || kind === "sessions") {
    const out = { ...cloud, ...local };
    const list = kind === "sessions" ? "entries" : "exercises";
    const items = mergeExercises(local[list], cloud[list], kind === "sessions" ? "exercise" : "name");
    if (items.length || kind === "sessions") out[list] = items;
    if (local.note && cloud.note && local.note !== cloud.note) out.note = local.note.includes(cloud.note) ? local.note : cloud.note.includes(local.note) ? cloud.note : `${cloud.note}\n${local.note}`;
    return out;
  }
  if (kind === "checkins") return { ...cloud, ...local, ...(cloud.rom || local.rom ? { rom: { ...cloud.rom, ...local.rom } } : {}) };
  if (kind === "days") return local.at > cloud.at ? local : cloud;
  // A device joining for the first time takes the cloud's setup, not its own defaults.
  return known ? local : cloud;
}

/**
 * Combines this device with the cloud. `base` is what they last agreed on: a
 * record missing from one side counts as deleted only if it was in the base.
 */
export function mergeSnapshots(base: Snapshot | null, local: Snapshot, cloud: Snapshot | null): Snapshot {
  if (!cloud) return local;
  // Losing several workouts at once is a wiped device, not someone deleting them.
  if (base) {
    const gone = (side: Snapshot) => RECORDS.reduce((n, k) => n + Object.keys(base![k]).filter((key) => !side[k][key]).length, 0);
    const total = RECORDS.reduce((n, k) => n + Object.keys(base![k]).length, 0);
    const wiped = (side: Snapshot) => gone(side) > 3 || (total > 1 && gone(side) === total);
    if (wiped(local) || wiped(cloud) || (base.settings.settings && !local.settings.settings)) base = null;
  }
  const out = { v: SNAPSHOT_VERSION } as Snapshot;
  for (const kind of KINDS) {
    out[kind] = {};
    for (const key of new Set([...Object.keys(cloud[kind] ?? {}), ...Object.keys(local[kind])])) {
      const l = local[kind][key];
      const c = cloud[kind]?.[key];
      const b = base?.[kind]?.[key];
      let doc: Doc | undefined;
      if (l && c) doc = sameSnapshot(l, c) || (b && sameSnapshot(l, b)) ? c : b && sameSnapshot(c, b) ? l : mergeDoc(kind, l, c, Boolean(b));
      else {
        const only = l ?? c;
        doc = b && sameSnapshot(only, b) ? undefined : only;
      }
      if (doc) out[kind][key] = doc;
    }
  }
  return out;
}

/** Makes this device match a snapshot, keeping its own ids. Call inside a transaction. */
async function apply(db: RehabDB, target: Snapshot, { rows, snapshot }: Awaited<ReturnType<typeof readAll>>): Promise<void> {
  const exerciseId = new Map([...rows.exercises].map(([key, e]) => [key, e.id as number]));
  // Exercises come before sessions in KINDS, so their ids are ready.
  for (const kind of KINDS) {
    const table = db.table(kind);
    for (const [key, row] of rows[kind]) {
      if (target[kind][key]) continue;
      if (kind === "sessions") await db.entries.where("sessionId").equals(row.id).delete();
      await table.delete(row[table.schema.primKey.keyPath as string]);
    }
    for (const [key, doc] of Object.entries(target[kind])) {
      if (snapshot[kind][key] && sameSnapshot(snapshot[kind][key], doc)) continue;
      const row = rows[kind].get(key);
      const { entries, ...fields } = doc as Doc & { entries?: Array<Doc & { exercise: string }> };
      const id = (await table.put(NATURAL.includes(kind) || !row ? fields : { ...fields, id: row.id })) as number;
      if (kind === "exercises") exerciseId.set(key, id);
      if (kind !== "sessions") continue;
      await db.entries.where("sessionId").equals(id).delete();
      for (const { exercise, ...e } of entries ?? []) {
        let ex = exerciseId.get(exercise);
        if (ex === undefined) {
          ex = (await db.exercises.add({ name: exercise.replace(/\|\d+$/, ""), category: "cuff", measure: "reps", archived: false })) as number;
          exerciseId.set(exercise, ex);
        }
        await db.entries.add({ ...(e as unknown as Entry), sessionId: id, exerciseId: ex });
      }
    }
  }
}

/** Merges the cloud into this device in one step, so an edit can't slip in between. */
export async function mergeIntoDevice(db: RehabDB, base: Snapshot | null, cloud: Snapshot | null): Promise<{ merged: Snapshot; changed: boolean }> {
  return db.transaction("rw", [...SYNC_TABLES], async () => {
    const now = await readAll(db);
    const merged = mergeSnapshots(base, now.snapshot, cloud);
    const changed = !sameSnapshot(merged, now.snapshot);
    if (changed) await apply(db, merged, now);
    return { merged, changed };
  });
}

