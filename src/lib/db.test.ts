import "fake-indexeddb/auto";
import Dexie from "dexie";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildCsv, exportBackup, restoreBackup, validateBackup } from "./backup";
import { initializeApp, previousWork, RehabDB, saveSession } from "./db";
import { DEFAULT_BANDS } from "./defaults";
import { DEFAULT_PLAN } from "./plan";
import { summarizeSets } from "./stats";
import { clearDemoData, hasDemoData, seedDemoData } from "./demo";

let db: RehabDB;
let n = 0;

beforeEach(async () => {
  db = new RehabDB(`test-${n++}`);
  await initializeApp(db, { surgeryDate: "2026-07-16", side: "right", repairType: "bankart" });
});

afterEach(async () => {
  await db.delete();
});

describe("initializeApp", () => {
  it("saves settings and seeds the library, phases and milestones", async () => {
    expect((await db.settings.get("settings"))?.surgeryDate).toBe("2026-07-16");
    expect(await db.exercises.count()).toBe(15);
    expect(await db.phases.count()).toBe(6);
    expect(await db.milestones.count()).toBe(4);
  });

  it("doesn't duplicate seeds when run again", async () => {
    await initializeApp(db, { surgeryDate: "2026-07-17" });
    expect(await db.exercises.count()).toBe(15);
    expect((await db.settings.get("settings"))?.surgeryDate).toBe("2026-07-17");
  });
});

describe("upgrading the live app's database", () => {
  it("keeps version 3 data and adds the plan table", async () => {
    const name = `test-upgrade-${n++}`;
    const old = new Dexie(name);
    old.version(3).stores({
      settings: "id", phases: "number", clearances: "++id, date", exercises: "++id, name", sessions: "++id, date",
      entries: "++id, sessionId, exerciseId", checkins: "date", strength: "++id, date", milestones: "++id, date",
      trainingLogs: "++id, date, [type+date]", trainingTemplates: "++id, type",
    });
    await old.table("trainingLogs").add({ date: "2026-12-21", type: "lower", exercises: [{ name: "Belt squat", sets: 3, reps: 8, weightLb: 135 }] });
    old.close();
    const upgraded = new RehabDB(name);
    expect(await upgraded.trainingLogs.count()).toBe(1);
    expect(await upgraded.plan.count()).toBe(0);
    await upgraded.delete();
  });
});

describe("training journal storage", () => {
  it("stores multiple workouts on a date without changing rehab sessions", async () => {
    await db.sessions.add({ date: "2026-12-27", note: "Rehab" });
    await db.trainingLogs.add({ date: "2026-12-27", type: "long" });
    await db.trainingLogs.add({ date: "2026-12-27", type: "other", note: "Extra session" });
    expect(await db.trainingLogs.where("date").equals("2026-12-27").count()).toBe(2);
    expect(await db.sessions.toArray()).toMatchObject([{ date: "2026-12-27", note: "Rehab" }]);
  });
});

describe("previousWork", () => {
  it("plans the latest session's exercises and finds each exercise's last entry", async () => {
    const older = await saveSession(db, { date: "2026-12-10" }, [
      { exerciseId: 1, sets: 1, load: { kind: "none" } },
      { exerciseId: 2, sets: 2, reps: 8, load: { kind: "lb", value: 5 } },
    ]);
    const newer = await saveSession(db, { date: "2026-12-12" }, [{ exerciseId: 1, sets: 3, reps: 12, load: { kind: "none" } }]);
    const work = await previousWork(db, "2026-12-15");
    expect(work.plan).toEqual([1]);
    expect(work.last.get(1)?.sessionId).toBe(newer);
    expect(work.last.get(2)?.sessionId).toBe(older);
  });

  it("ignores later sessions and the one being edited", async () => {
    const id = await saveSession(db, { date: "2026-12-12" }, [{ exerciseId: 1, sets: 3, load: { kind: "none" } }]);
    expect((await previousWork(db, "2026-12-12", id)).plan).toEqual([]);
    expect((await previousWork(db, "2026-12-11")).last.size).toBe(0);
  });
});

describe("saveSession", () => {
  it("keeps a different weight for every set", async () => {
    const setList = [
      { load: { kind: "lb" as const, value: 5 }, reps: 12 },
      { load: { kind: "lb" as const, value: 7.5 }, reps: 10 },
    ];
    const id = await saveSession(db, { date: "2026-12-15" }, [{ exerciseId: 1, ...summarizeSets(setList, DEFAULT_BANDS) }]);
    const [e] = await db.entries.where("sessionId").equals(id).toArray();
    expect(e).toMatchObject({ sets: 2, reps: 12, load: { kind: "lb", value: 7.5 }, setList });
  });

  it("replaces a session's entries when saving an edit", async () => {
    const id = await saveSession(db, { date: "2026-12-15" }, [
      { exerciseId: 1, sets: 2, load: { kind: "none" } },
      { exerciseId: 2, sets: 2, load: { kind: "none" } },
    ]);
    await saveSession(db, { id, date: "2026-12-15", note: "edited" }, [{ exerciseId: 1, sets: 4, load: { kind: "none" } }]);
    expect(await db.sessions.count()).toBe(1);
    expect((await db.entries.where("sessionId").equals(id).toArray()).map((e) => e.sets)).toEqual([4]);
  });
});

describe("demo data", () => {
  it("seeds and fully clears demo data without touching real logs", async () => {
    const real = (await db.sessions.add({ date: "2026-12-14" })) as number;
    await db.entries.add({ sessionId: real, exerciseId: 1, sets: 2, load: { kind: "none" } });
    await seedDemoData(db, "2026-12-15");
    expect(await hasDemoData(db)).toBe(true);

    await clearDemoData(db);
    expect(await hasDemoData(db)).toBe(false);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.entries.count()).toBe(1);
    expect(await db.strength.count()).toBe(0);
  });
});

describe("backup and restore", () => {
  it("round-trips everything", async () => {
    await seedDemoData(db, "2026-12-15");
    await db.trainingLogs.add({ date: "2026-12-17", type: "speed", distanceMi: 3, durationSeconds: 1440, intervals: "6 × 400 m", hyrox: true });
    await db.trainingTemplates.add({ type: "lower", name: "Leg day", exercises: [{ name: "Squat", sets: 3, reps: 8, weightLb: 95 }] });
    await db.plan.put({ ...DEFAULT_PLAN, longestRunMi: 7 });
    const backup = JSON.parse(JSON.stringify(await exportBackup(db)));
    expect(validateBackup(backup)).toBeNull();

    const other = new RehabDB(`test-restore-${n++}`);
    await initializeApp(other, { surgeryDate: "2020-01-01" });
    await other.sessions.add({ date: "2020-02-01" });
    await restoreBackup(other, backup);

    expect((await other.settings.get("settings"))?.surgeryDate).toBe("2026-07-16");
    expect(await other.sessions.count()).toBe(await db.sessions.count());
    expect(await other.entries.count()).toBe(await db.entries.count());
    expect(await other.checkins.count()).toBe(await db.checkins.count());
    expect(await other.trainingLogs.toArray()).toEqual(await db.trainingLogs.toArray());
    expect(await other.trainingTemplates.toArray()).toEqual(await db.trainingTemplates.toArray());
    expect((await other.plan.get("plan"))?.longestRunMi).toBe(7);
    await other.delete();
  });

  it("restores legacy shoulder backups without replacing training data", async () => {
    const backup = await exportBackup(db);
    backup.version = 1;
    delete backup.data.plan;
    delete backup.data.trainingLogs;
    delete backup.data.trainingTemplates;
    await db.settings.update("settings", { surgeryDate: "2026-08-01" });
    await db.trainingLogs.add({ date: "2026-12-17", type: "long" });
    await db.trainingTemplates.add({ type: "long", name: "Long run" });
    await restoreBackup(db, backup);
    expect((await db.settings.get("settings"))?.surgeryDate).toBe("2026-07-16");
    expect(await db.trainingLogs.count()).toBe(1);
    expect(await db.trainingTemplates.count()).toBe(1);
  });

  it("restores a version 2 backup and leaves the plan alone", async () => {
    const backup = await exportBackup(db);
    backup.version = 2;
    delete backup.data.plan;
    await db.plan.put({ ...DEFAULT_PLAN, longestRunMi: 8 });
    await restoreBackup(db, backup);
    expect((await db.plan.get("plan"))?.longestRunMi).toBe(8);
  });

  it("backs up training without shoulder setup", async () => {
    await db.settings.clear();
    await db.trainingLogs.add({ date: "2026-12-17", type: "speed" });
    const backup = await exportBackup(db);
    expect(validateBackup(backup)).toBeNull();
    expect(backup.data.trainingLogs).toHaveLength(1);
  });

  it("rejects files that aren't backups", () => {
    expect(validateBackup({})).toMatch(/isn't a Shoulder Rehab Tracker backup/);
    expect(validateBackup({ app: "shoulder-rehab-tracker", version: 99, data: {} })).toMatch(/newer version/);
    expect(validateBackup(null)).toMatch(/isn't a backup/);
  });
});

describe("buildCsv", () => {
  it("writes one row per entry, check-in and strength check, and escapes text", () => {
    const csv = buildCsv({
      exercises: [{ id: 1, name: "Band rows, light", category: "pull", measure: "load", archived: false }],
      sessions: [{ id: 1, date: "2026-12-01", note: 'felt "good"' }],
      entries: [{ sessionId: 1, exerciseId: 1, sets: 3, reps: 12, load: { kind: "band", color: "Red" }, rir: 2, pain: 1 }],
      checkins: [{ date: "2026-12-02", painRest: 1, rom: { flexion: 170 } }],
      strength: [{ date: "2026-12-03", repaired: { kind: "band", color: "Red" }, other: { kind: "band", color: "Green" } }],
    });
    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('exercise,2026-12-01,"Band rows, light",pull,3,12,,Red band,2,1,,,,,,,,,"felt ""good""",');
    expect(lines[2]).toContain("checkin,2026-12-02");
    expect(lines[3]).toContain("Red band,Green band");
  });
});
