import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_PHASES, type Phase, type PhaseClearance } from "./phases";
import { defaultSettings, SEED_EXERCISES, SEED_MILESTONES } from "./defaults";
import type { TrainingLog, TrainingTemplate } from "./training";
import type {
  Checkin,
  Entry,
  Exercise,
  Milestone,
  Session,
  Settings,
  StrengthCheck,
} from "./types";

export class RehabDB extends Dexie {
  settings!: EntityTable<Settings, "id">;
  phases!: EntityTable<Phase, "number">;
  clearances!: EntityTable<PhaseClearance, "id">;
  exercises!: EntityTable<Exercise, "id">;
  sessions!: EntityTable<Session, "id">;
  entries!: EntityTable<Entry, "id">;
  checkins!: EntityTable<Checkin, "date">;
  strength!: EntityTable<StrengthCheck, "id">;
  milestones!: EntityTable<Milestone, "id">;
  trainingLogs!: EntityTable<TrainingLog, "id">;
  trainingTemplates!: EntityTable<TrainingTemplate, "id">;

  constructor(name = "shoulder-rehab-tracker") {
    super(name);
    this.version(1).stores({
      settings: "id",
      phases: "number",
      clearances: "++id, date",
      exercises: "++id, name",
      sessions: "++id, date",
      entries: "++id, sessionId, exerciseId",
      checkins: "date",
      strength: "++id, date",
      milestones: "++id, date",
    });
    this.version(2).stores({ trainingLogs: "++id, date" });
    this.version(3).stores({ trainingLogs: "++id, date, [type+date]", trainingTemplates: "++id, type" });
  }
}

export const db = new RehabDB();

/** First-run setup: saves settings and seeds the exercise library, phases and milestones. */
export async function initializeApp(
  database: RehabDB,
  settings: Partial<Settings> & { surgeryDate: string },
): Promise<void> {
  await database.transaction(
    "rw",
    [database.settings, database.phases, database.exercises, database.milestones],
    async () => {
      await database.settings.put({ ...defaultSettings(settings.surgeryDate), ...settings, id: "settings" });
      if ((await database.phases.count()) === 0) await database.phases.bulkAdd(DEFAULT_PHASES);
      if ((await database.exercises.count()) === 0) await database.exercises.bulkAdd(SEED_EXERCISES);
      if ((await database.milestones.count()) === 0) await database.milestones.bulkAdd(SEED_MILESTONES);
    },
  );
}

export type DraftEntry = Omit<Entry, "id" | "sessionId">;

/**
 * "Repeat last session": the most recent session's exercises, sets, reps and
 * loads as a draft (notes are left out). Returns [] when there is no session.
 */
export async function lastSessionTemplate(database: RehabDB, excludeSessionId?: number): Promise<DraftEntry[]> {
  const sessions = await database.sessions.orderBy("date").reverse().toArray();
  const last = sessions.find((s) => s.id !== excludeSessionId);
  if (!last?.id) return [];
  const entries = await database.entries.where("sessionId").equals(last.id).sortBy("id");
  return entries.map((e) => ({
    exerciseId: e.exerciseId,
    sets: e.sets,
    reps: e.reps,
    seconds: e.seconds,
    load: e.load,
    rir: e.rir,
    pain: e.pain,
  }));
}

/** Creates or updates a session and replaces its entries. Returns the session id. */
export async function saveSession(
  database: RehabDB,
  session: Session,
  entries: DraftEntry[],
): Promise<number> {
  return database.transaction("rw", [database.sessions, database.entries], async () => {
    const record: Session = { date: session.date };
    if (session.id !== undefined) record.id = session.id;
    if (session.note) record.note = session.note;
    const id = (await database.sessions.put(record)) as number;
    await database.entries.where("sessionId").equals(id).delete();
    await database.entries.bulkAdd(entries.map((e) => ({ ...e, sessionId: id })));
    return id;
  });
}

export async function deleteSession(database: RehabDB, sessionId: number): Promise<void> {
  await database.transaction("rw", [database.sessions, database.entries], async () => {
    await database.entries.where("sessionId").equals(sessionId).delete();
    await database.sessions.delete(sessionId);
  });
}
