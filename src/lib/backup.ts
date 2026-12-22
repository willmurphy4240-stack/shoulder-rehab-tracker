import type { RehabDB } from "./db";
import { loadLabel, setsLabel } from "./stats";
import type { Phase, PhaseClearance } from "./phases";
import type { Checkin, Entry, Exercise, Milestone, Session, Settings, StrengthCheck } from "./types";

export const BACKUP_APP = "shoulder-rehab-tracker";
export const BACKUP_VERSION = 1;

export interface BackupData {
  settings: Settings[];
  phases: Phase[];
  clearances: PhaseClearance[];
  exercises: Exercise[];
  sessions: Session[];
  entries: Entry[];
  checkins: Checkin[];
  strength: StrengthCheck[];
  milestones: Milestone[];
}

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  data: BackupData;
}

const TABLES = [
  "settings",
  "phases",
  "clearances",
  "exercises",
  "sessions",
  "entries",
  "checkins",
  "strength",
  "milestones",
] as const;

export async function exportBackup(db: RehabDB, now = new Date()): Promise<BackupFile> {
  const data = {} as BackupData;
  for (const t of TABLES) {
    (data as unknown as Record<string, unknown[]>)[t] = await db.table(t).toArray();
  }
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

/** Checks a parsed file and returns a readable error, or null if it looks valid. */
export function validateBackup(value: unknown): string | null {
  if (!value || typeof value !== "object") return "This file isn't a backup.";
  const v = value as Partial<BackupFile>;
  if (v.app !== BACKUP_APP) return "This file isn't a Shoulder Rehab Tracker backup.";
  if (typeof v.version !== "number" || v.version > BACKUP_VERSION)
    return "This backup is from a newer version of the app. Update the app first.";
  if (!v.data || typeof v.data !== "object") return "The backup has no data.";
  for (const t of TABLES) {
    if (!Array.isArray((v.data as unknown as Record<string, unknown>)[t])) return `The backup is missing "${t}".`;
  }
  if (v.data.settings.length !== 1) return "The backup has no setup details.";
  return null;
}

/** Replaces everything on this device with the backup's contents. */
export async function restoreBackup(db: RehabDB, file: BackupFile): Promise<void> {
  const error = validateBackup(file);
  if (error) throw new Error(error);
  await db.transaction("rw", TABLES.map((t) => db.table(t)), async () => {
    for (const t of TABLES) {
      await db.table(t).clear();
      await db.table(t).bulkAdd((file.data as unknown as Record<string, unknown[]>)[t]);
    }
  });
}

function csvCell(value: unknown): string {
  if (value === undefined || value === null) return "";
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_HEADER = [
  "record_type",
  "date",
  "exercise",
  "category",
  "sets",
  "reps",
  "seconds",
  "load",
  "reps_in_reserve",
  "pain",
  "pain_rest",
  "pain_sleep",
  "flexion",
  "er_side",
  "er_90",
  "ir",
  "repaired_side_load",
  "other_side_load",
  "note",
  "each_set",
];

/** One CSV with every log: exercise entries, daily check-ins and strength checks. */
export function buildCsv(data: Pick<BackupData, "exercises" | "sessions" | "entries" | "checkins" | "strength">): string {
  const exercise = new Map(data.exercises.map((e) => [e.id, e]));
  const session = new Map(data.sessions.map((s) => [s.id, s]));
  const rows: unknown[][] = [];

  for (const e of data.entries) {
    const s = session.get(e.sessionId);
    const ex = exercise.get(e.exerciseId);
    if (!s) continue;
    rows.push([
      "exercise", s.date, ex?.name ?? `#${e.exerciseId}`, ex?.category, e.sets, e.reps, e.seconds,
      e.load.kind === "none" ? "" : loadLabel(e.load), e.rir, e.pain, "", "", "", "", "", "", "", "",
      [s.note, e.note].filter(Boolean).join(" | "),
      e.setList ? setsLabel(e, ex?.measure) : "",
    ]);
  }
  for (const c of data.checkins) {
    rows.push([
      "checkin", c.date, "", "", "", "", "", "", "", "", c.painRest, c.painSleep,
      c.rom?.flexion, c.rom?.erSide, c.rom?.er90, c.rom?.ir, "", "", "", "",
    ]);
  }
  for (const st of data.strength) {
    rows.push([
      "strength", st.date, "One-arm external rotation", "", "", "", "", "", "", "", "", "", "", "", "", "",
      loadLabel(st.repaired), loadLabel(st.other), "", "",
    ]);
  }
  rows.sort((a, b) => String(a[1]).localeCompare(String(b[1])) || String(a[0]).localeCompare(String(b[0])));
  return [CSV_HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}

/** Saves a file: uses the iPhone share sheet when available, else a normal download. */
export async function saveFile(name: string, contents: string, type: string): Promise<void> {
  const blob = new Blob([contents], { type });
  const file = new File([blob], name, { type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: name });
      return;
    } catch (err) {
      if ((err as DOMException).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
