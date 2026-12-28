import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { importDays } from "./day-store";
import { initializeApp, RehabDB, saveSession } from "./db";
import { seedDemoData } from "./demo";
import { takeSnapshot, type Snapshot } from "./snapshot";
import { SyncDB, syncOnce, type Remote } from "./sync";

let n = 0;
let versions: Snapshot[] = [];
const cloud: Remote = {
  latestRev: async () => versions.length,
  read: async (rev) => structuredClone(versions[rev - 1]),
  push: async (rev, data) => {
    if (rev !== versions.length + 1) return false;
    versions.push(structuredClone(data));
    return true;
  },
};
function device() {
  const db = new RehabDB(`sync-${++n}`);
  const state = new SyncDB(`sync-state-${n}`);
  return { db, state, sync: (remote = cloud) => syncOnce(db, state, "me", remote) };
}
type Device = ReturnType<typeof device>;
const lift = (d: Device, date: string, name = "Belt squat", sets = 3) => d.db.trainingLogs.add({ date, type: "lower", exercises: [{ name, sets, reps: 8, weightLb: 135 }] });
const dates = async (d: Device) => (await d.db.trainingLogs.orderBy("date").toArray()).map((l) => l.date);
const setup = (d: Device) => initializeApp(d.db, { surgeryDate: "2026-07-16" });

beforeEach(() => {
  versions = [];
});

describe("cloud sync", () => {
  it("restores everything on an empty device, including PT by exercise", async () => {
    const a = device();
    await setup(a);
    await saveSession(a.db, { date: "2026-12-21", note: "ok" }, [{ exerciseId: 7, sets: 2, load: { kind: "lb", value: 5 }, reps: 12, pain: 1 }]);
    await lift(a, "2026-12-21");
    await a.sync();
    const b = device();
    expect(await b.sync()).toBe(true);
    expect(await takeSnapshot(b.db)).toEqual(await takeSnapshot(a.db));
    const [entry] = await b.db.entries.toArray();
    expect((await b.db.exercises.get(entry.exerciseId))!.name).toBe((await a.db.exercises.get(7))!.name);
  });

  it("carries one day's exercise changes across, newest first", async () => {
    const a = device(), b = device();
    await setup(a);
    await setup(b);
    const key = "2026-12-28:lower";
    await a.db.days.put({ key, value: ["Leg press"], at: 5 });
    await a.db.days.put({ key: "2026-12-28:log-3", value: ["Only here"], at: 5 });
    await b.db.days.put({ key, value: ["Belt squat"], at: 9 });
    await b.db.days.put({ key: "2026-12-28:type", value: "lower", at: 1 });
    await a.sync();
    await b.sync();
    await a.sync();
    for (const d of [a, b]) expect((await d.db.days.get(key))!.value).toEqual(["Belt squat"]);
    expect((await a.db.days.get("2026-12-28:type"))!.value).toBe("lower");
    expect(await b.db.days.get("2026-12-28:log-3")).toBeUndefined();
    expect(await a.db.days.get("2026-12-28:log-3")).toBeDefined();
  });

  it("adds day changes to an account saved before they were shared", async () => {
    const a = device();
    await setup(a);
    await lift(a, "2026-12-21");
    const { days: _days, ...old } = await takeSnapshot(a.db);
    versions = [{ ...old, v: 1 } as Snapshot];
    await a.state.agreed.put({ id: "me", rev: 1, data: versions[0] });
    const kept = new Map([["day:2026-12-28:lower", '["Leg press"]'], ["day:bad", "{"], ["other", "1"]]);
    const storage = { get length() { return kept.size; }, key: (i: number) => [...kept.keys()][i] ?? null, getItem: (k: string) => kept.get(k) ?? null, removeItem: (k: string) => void kept.delete(k) } as unknown as Storage;
    await importDays(a.db, storage);
    expect([...kept.keys()]).toEqual(["other"]);
    await a.sync();
    expect(versions[1].v).toBe(2);
    expect(versions[1].days["2026-12-28:lower"]).toMatchObject({ value: ["Leg press"] });
    expect(versions[1].trainingLogs).toEqual(versions[0].trainingLogs);
  });

  it("combines two devices that both had data before signing in", async () => {
    const a = device(), b = device();
    await setup(a);
    await setup(b);
    await b.db.exercises.delete(1); // ids no longer line up
    await lift(a, "2026-12-21");
    await lift(b, "2026-12-22");
    await lift(b, "2026-12-21", "Hack squat");
    await a.sync();
    await b.sync();
    await a.sync();
    expect(await dates(a)).toEqual(["2026-12-21", "2026-12-22"]);
    expect((await a.db.trainingLogs.where("date").equals("2026-12-21").first())!.exercises!.map((e) => e.name).sort()).toEqual(["Belt squat", "Hack squat"]);
    expect(await takeSnapshot(a.db)).toEqual(await takeSnapshot(b.db));
  });

  it("gets data back after a device is wiped, whether or not it remembers syncing", async () => {
    const a = device();
    await setup(a);
    for (const d of ["18", "19"]) await lift(a, `2026-12-${d}`);
    await a.sync();
    await Promise.all(a.db.tables.map((t) => t.clear()));
    await a.sync();
    expect(await dates(a)).toEqual(["2026-12-18", "2026-12-19"]);
    expect(await a.db.settings.count()).toBe(1);
    // Wiped, then set up again and used before syncing
    await Promise.all(a.db.tables.map((t) => t.clear()));
    await setup(a);
    await lift(a, "2026-12-23");
    await a.sync();
    expect(await dates(a)).toEqual(["2026-12-18", "2026-12-19", "2026-12-23"]);
  });

  it("passes on a deliberate delete and an edit, and keeps local ids", async () => {
    const a = device(), b = device();
    await setup(a);
    const keep = await lift(a, "2026-12-20");
    const gone = await lift(a, "2026-12-21");
    await a.sync();
    await b.sync();
    await a.db.trainingLogs.delete(gone);
    const mine = (await b.db.trainingLogs.where("date").equals("2026-12-20").first())!;
    await b.db.trainingLogs.put({ ...mine, note: "good" });
    await b.sync();
    await a.sync();
    await b.sync();
    expect(await dates(b)).toEqual(["2026-12-20"]);
    expect(await a.db.trainingLogs.get(keep)).toMatchObject({ note: "good" });
  });

  it("lets someone delete their only workout", async () => {
    const a = device();
    await setup(a);
    const id = await lift(a, "2026-12-20");
    await a.sync();
    await a.db.trainingLogs.delete(id);
    await a.sync();
    await a.sync();
    expect(await dates(a)).toEqual([]);
  });

  it("retries when another device saves first", async () => {
    const a = device(), b = device();
    await lift(a, "2026-12-20");
    await lift(b, "2026-12-21");
    let raced = false;
    await a.sync({ ...cloud, push: async (rev, data) => { if (!raced) { raced = true; await b.sync(); } return cloud.push(rev, data); } });
    expect(await dates(a)).toEqual(["2026-12-20", "2026-12-21"]);
    expect(versions).toHaveLength(2);
  });

  it("saves nothing new when nothing changed, and keeps example data on the device", async () => {
    const a = device();
    await setup(a);
    await seedDemoData(a.db, "2026-12-22");
    const before = await a.db.sessions.count();
    await a.sync();
    expect(await a.sync()).toBe(false);
    expect(versions).toHaveLength(1);
    expect(Object.keys(versions[0].sessions)).toHaveLength(0);
    expect(await a.db.sessions.count()).toBe(before);
  });
});
