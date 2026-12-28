import Dexie, { type EntityTable } from "dexie";
import { DEFAULT_PHASES, type Phase, type PhaseClearance } from "./phases";
import { defaultSettings, SEED_EXERCISES, SEED_MILESTONES } from "./defaults";
import type { DayChoice } from "./day-store";
import type { Plan } from "./plan";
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
  plan!: EntityTable<Plan, "id">;
  days!: EntityTable<DayChoice, "key">;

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
    this.version(4).stores({ plan: "id" });
    this.version(5).stores({ days: "key" });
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

/** Sessions that came before this page, newest first. Same-day sessions count when they aren't the one being edited. */
export async function earlierSessions(database: RehabDB, date: string, excludeSessionId?: number): Promise<Session[]> {
  const sessions = await database.sessions.where("date").belowOrEqual(date).toArray();
  return sessions
    .filter((s) => s.id !== excludeSessionId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id! - a.id!);
}

export interface PreviousWork {
  /** Exercises from the most recent earlier session, in order */
  plan: number[];
  /** Each exercise's most recent entry that has sets, by exercise id */
  last: Map<number, Entry>;
}

/** What to pencil in on a page: the last session's exercises and what was done last time for each. */
export async function previousWork(database: RehabDB, date: string, excludeSessionId?: number): Promise<PreviousWork> {
  const sessions = await earlierSessions(database, date, excludeSessionId);
  const bySession = new Map<number, Entry[]>();
  for (const e of await database.entries.orderBy("id").toArray()) {
    const list = bySession.get(e.sessionId);
    if (list) list.push(e);
    else bySession.set(e.sessionId, [e]);
  }
  const last = new Map<number, Entry>();
  for (const s of sessions)
    for (const e of bySession.get(s.id!) ?? []) if (e.sets > 0 && !last.has(e.exerciseId)) last.set(e.exerciseId, e);
  const plan = [...new Set((sessions[0] ? (bySession.get(sessions[0].id!) ?? []) : []).map((e) => e.exerciseId))];
  return { plan, last };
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
