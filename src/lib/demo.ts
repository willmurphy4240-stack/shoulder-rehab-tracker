import { addDays, type ISODate } from "./dates";
import type { RehabDB } from "./db";
import { DEFAULT_BANDS } from "./defaults";
import { summarizeSets } from "./stats";
import type { Entry, Load } from "./types";

/**
 * Three weeks of clearly marked example data, so the dashboard isn't empty on
 * first run. Everything here has `demo: true` and can be cleared in one tap.
 */
export async function seedDemoData(db: RehabDB, today: ISODate): Promise<void> {
  const exercises = await db.exercises.toArray();
  const id = (name: string) => exercises.find((e) => e.name === name)?.id;
  const band = (color: string): Load => ({ kind: "band", color });
  const plan: Array<{ name: string; sets: number; reps?: number; seconds?: number; load?: (i: number) => Load }> = [
    { name: "Band external rotation", sets: 3, reps: 15, load: (i) => band(i < 10 ? "Yellow" : "Red") },
    { name: "Band rows", sets: 3, reps: 12, load: (i) => band(i < 6 ? "Red" : "Green") },
    { name: "Prone Y raises", sets: 3, reps: 10 },
    { name: "Push-up plus", sets: 2, reps: 10 },
    { name: "Isometric internal rotation", sets: 3, seconds: 20 },
  ];

  const sessionDays = [20, 19, 17, 16, 15, 13, 12, 10, 9, 8, 6, 5, 3, 2, 1];

  await db.transaction("rw", [db.sessions, db.entries, db.checkins, db.strength], async () => {
    for (let i = 0; i < sessionDays.length; i++) {
      const date = addDays(today, -sessionDays[i]);
      const sessionId = (await db.sessions.add({ date, demo: true })) as number;
      const entries: Entry[] = [];
      for (const p of plan) {
        const exerciseId = id(p.name);
        if (!exerciseId) continue;
        entries.push({
          sessionId,
          exerciseId,
          sets: p.sets,
          reps: p.reps ? p.reps + Math.floor(i / 5) : undefined,
          seconds: p.seconds ? p.seconds + Math.floor(i / 4) * 5 : undefined,
          load: p.load ? p.load(i) : { kind: "none" },
          rir: 2,
          pain: Math.max(0, 3 - Math.floor(i / 5)),
        });
      }
      const sideLying = id("Side-lying external rotation");
      if (sideLying) {
        const base = 2 + Math.floor(i / 5);
        const setList = [0, 1, 2].map((n) => ({ load: { kind: "lb" as const, value: base + n }, reps: 12 - n * 2 }));
        entries.push({ sessionId, exerciseId: sideLying, ...summarizeSets(setList, DEFAULT_BANDS), rir: 2, pain: 1 });
      }
      await db.entries.bulkAdd(entries);
    }

    for (let d = 20; d >= 0; d -= 1) {
      if (d % 3 !== 0 && d > 2) continue;
      await db.checkins.put({
        date: addDays(today, -d),
        demo: true,
        painRest: d > 10 ? 2 : 1,
        painSleep: d > 14 ? 2 : 1,
        rom: { flexion: 165 - Math.round(d / 2), erSide: 70 - Math.round(d / 4), er90: 85 - Math.round(d / 3), ir: 60 },
      });
    }

    await db.strength.bulkAdd([
      { date: addDays(today, -18), repaired: band("Yellow"), other: band("Green"), demo: true },
      { date: addDays(today, -9), repaired: band("Red"), other: band("Green"), demo: true },
      { date: addDays(today, -2), repaired: band("Red"), other: band("Blue"), demo: true },
    ]);
  });
}

export async function hasDemoData(db: RehabDB): Promise<boolean> {
  const sessions = await db.sessions.filter((s) => s.demo === true).count();
  const checkins = await db.checkins.filter((c) => c.demo === true).count();
  return sessions + checkins > 0;
}

export async function clearDemoData(db: RehabDB): Promise<void> {
  await db.transaction("rw", [db.sessions, db.entries, db.checkins, db.strength, db.milestones], async () => {
    const demoSessions = await db.sessions.filter((s) => s.demo === true).primaryKeys();
    if (demoSessions.length) await db.entries.where("sessionId").anyOf(demoSessions as number[]).delete();
    await db.sessions.bulkDelete(demoSessions);
    await db.checkins.filter((c) => c.demo === true).delete();
    await db.strength.filter((s) => s.demo === true).delete();
    await db.milestones.filter((m) => m.demo === true).delete();
  });
}
