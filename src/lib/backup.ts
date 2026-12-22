import type { RehabDB } from "./db";
import { loadLabel, setsLabel } from "./stats";
import type { Phase, PhaseClearance } from "./phases";
import type { Plan } from "./plan";
import { TRAINING_TYPES, type TrainingLog, type TrainingTemplate } from "./training";
import { isValidISODate } from "./dates";
import type { Checkin, Entry, Exercise, Milestone, Session, Settings, StrengthCheck } from "./types";

export const BACKUP_APP = "shoulder-rehab-tracker";
export const BACKUP_VERSION = 3;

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
  trainingLogs?: TrainingLog[];
  trainingTemplates?: TrainingTemplate[];
  plan?: Plan[];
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
const TRAINING_TABLES = ["trainingLogs", "trainingTemplates"] as const;
const ALL_TABLES = [...TABLES, ...TRAINING_TABLES, "plan"] as const;

/** Version 1 covers shoulder data, 2 adds training logs, 3 adds the training plan. */
const tablesIn = (version: number) => (version === 1 ? TABLES : version === 2 ? ([...TABLES, ...TRAINING_TABLES] as const) : ALL_TABLES);

export async function exportBackup(db: RehabDB, now = new Date()): Promise<BackupFile> {
  const data = await db.transaction("r", ALL_TABLES.map((t) => db.table(t)), async () => {
    const entries = await Promise.all(ALL_TABLES.map(async (t) => [t, await db.table(t).toArray()] as const));
    return Object.fromEntries(entries) as unknown as BackupData;
  });
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: now.toISOString(), data };
}

/** Checks a parsed file and returns a readable error, or null if it looks valid. */
export function validateBackup(value: unknown): string | null {
  if (!value || typeof value !== "object") return "This file isn't a backup.";
  const v = value as Partial<BackupFile>;
  if (v.app !== BACKUP_APP) return "This file isn't a Shoulder Rehab Tracker backup.";
  if (typeof v.version !== "number" || v.version > BACKUP_VERSION)
    return "This backup is from a newer version of the app. Update the app first.";
  if (![1, 2, 3].includes(v.version)) return "This backup version isn't supported.";
  if (!v.data || typeof v.data !== "object") return "The backup has no data.";
  for (const t of tablesIn(v.version)) {
    if (!Array.isArray(v.data[t])) return `The backup is missing "${t}".`;
  }
  if (v.data.settings.length > 1 || (v.version === 1 && v.data.settings.length !== 1)) return "The backup has invalid setup details.";
  if (v.version >= 2) {
    const validDetails = (record: TrainingLog | TrainingTemplate) => record &&
      TRAINING_TYPES.some((type) => type.id === record.type) &&
      (record.exercises === undefined || (Array.isArray(record.exercises) && record.exercises.every((exercise) => exercise && typeof exercise.name === "string")));
    if (v.data.trainingLogs!.some((log) => !validDetails(log) || typeof log.date !== "string" || !isValidISODate(log.date))) return "The backup has an invalid workout.";
    if (v.data.trainingTemplates!.some((template) => !validDetails(template) || typeof template.name !== "string")) return "The backup has an invalid template.";
  }
  return null;
}

/** Replaces the tables covered by the backup. Older files only cover shoulder data. */
export async function restoreBackup(db: RehabDB, file: BackupFile): Promise<void> {
  const error = validateBackup(file);
  if (error) throw new Error(error);
  const tables = tablesIn(file.version);
  await db.transaction("rw", tables.map((t) => db.table(t)), async () => {
    for (const t of tables) {
      await db.table(t).clear();
      await db.table(t).bulkAdd(file.data[t]!);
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
