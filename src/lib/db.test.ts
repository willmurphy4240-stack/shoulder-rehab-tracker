import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildCsv, exportBackup, restoreBackup, validateBackup } from "./backup";
import { initializeApp, lastSessionTemplate, RehabDB, saveSession } from "./db";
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

describe("training journal storage", () => {
  it("stores multiple workouts on a date without changing rehab sessions", async () => {
    await db.sessions.add({ date: "2026-12-27", note: "Rehab" });
    await db.trainingLogs.add({ date: "2026-12-27", type: "long" });
    await db.trainingLogs.add({ date: "2026-12-27", type: "other", note: "Extra session" });
    expect(await db.trainingLogs.where("date").equals("2026-12-27").count()).toBe(2);
    expect(await db.sessions.toArray()).toMatchObject([{ date: "2026-12-27", note: "Rehab" }]);
  });
});

describe("repeat last session", () => {
  it("drafts the latest session's entries, without notes", async () => {
    const ex = (await db.exercises.toArray())[0];
    const s1 = (await db.sessions.add({ date: "2026-12-12" })) as number;
    const s2 = (await db.sessions.add({ date: "2026-12-10" })) as number;
    await db.entries.add({ sessionId: s2, exerciseId: ex.id!, sets: 1, load: { kind: "none" } });
    await db.entries.add({ sessionId: s1, exerciseId: ex.id!, sets: 3, reps: 12, load: { kind: "band", color: "Red" }, note: "x" });

    const draft = await lastSessionTemplate(db);
    expect(draft).toHaveLength(1);
    expect(draft[0]).toMatchObject({ sets: 3, reps: 12, load: { kind: "band", color: "Red" } });
    expect(draft[0].note).toBeUndefined();

    const id = await saveSession(db, { date: "2026-12-15" }, draft);
    expect(await db.entries.where("sessionId").equals(id).count()).toBe(1);
  });

  it("skips the session being edited", async () => {
    const s1 = (await db.sessions.add({ date: "2026-12-12" })) as number;
    await db.entries.add({ sessionId: s1, exerciseId: 1, sets: 3, load: { kind: "none" } });
    expect(await lastSessionTemplate(db, s1)).toEqual([]);
  });

  it("is empty with no sessions", async () => {
    expect(await lastSessionTemplate(db)).toEqual([]);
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
    await other.delete();
  });

  it("restores legacy shoulder backups without replacing training data", async () => {
    const backup = await exportBackup(db);
    backup.version = 1;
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
    expect(lines[1]).toBe('exercise,2026-12-01,"Band rows, light",pull,3,12,,Red band,2,1,,,,,,,,,"felt ""good"""');
    expect(lines[2]).toContain("checkin,2026-12-02");
    expect(lines[3]).toContain("Red band,Green band");
  });
});
