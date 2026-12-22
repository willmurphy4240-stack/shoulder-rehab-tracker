import { describe, expect, it } from "vitest";
import { DEFAULT_BANDS } from "./defaults";
import {
  measureOf,
  exerciseProgress,
  loadToLb,
  setsLabel,
  painTrend,
  sessionsLast7Days,
  strengthSeries,
  weeklySets,
  weekStreak,
} from "./stats";
import type { Entry, Exercise, Session } from "./types";

const SURGERY = "2026-07-16"; // a Thursday; post-op weeks run Thu-Wed
const TODAY = "2026-12-15"; // day 152 = week 21, day 5

describe("loadToLb", () => {
  it("maps bands through the table, case-insensitively", () => {
    expect(loadToLb({ kind: "band", color: "yellow" }, DEFAULT_BANDS)).toBe(3.0);
    expect(loadToLb({ kind: "lb", value: 5 }, DEFAULT_BANDS)).toBe(5);
    expect(loadToLb({ kind: "band", color: "Purple" }, DEFAULT_BANDS)).toBeNull();
    expect(loadToLb({ kind: "none" }, DEFAULT_BANDS)).toBeNull();
  });
});

describe("sessionsLast7Days", () => {
  it("counts today and the previous 6 days only", () => {
    const sessions: Session[] = [
      { id: 1, date: "2026-12-15" },
      { id: 2, date: "2026-12-09" },
      { id: 3, date: "2026-12-08" },
      { id: 4, date: "2026-12-16" },
    ];
    expect(sessionsLast7Days(sessions, TODAY)).toBe(2);
  });
});

describe("weekStreak", () => {
  // Week 21 = Dec 10-16, week 20 = Dec 3-9, week 19 = Nov 26 - Dec 2
  const mk = (dates: string[]): Session[] => dates.map((date, i) => ({ id: i + 1, date }));

  it("counts consecutive past weeks that hit the target", () => {
    const s = mk(["2026-12-03", "2026-12-05", "2026-11-26", "2026-11-28"]);
    expect(weekStreak(s, SURGERY, TODAY, 2)).toBe(2);
  });

  it("does not break while the current week is still in progress", () => {
    const s = mk(["2026-12-03", "2026-12-05", "2026-12-10"]);
    expect(weekStreak(s, SURGERY, TODAY, 2)).toBe(1);
  });

  it("adds the current week once it hits the target", () => {
    const s = mk(["2026-12-03", "2026-12-05", "2026-12-10", "2026-12-12"]);
    expect(weekStreak(s, SURGERY, TODAY, 2)).toBe(2);
  });

  it("stops at a missed week", () => {
    const s = mk(["2026-12-03", "2026-12-05", "2026-11-19", "2026-11-21"]);
    expect(weekStreak(s, SURGERY, TODAY, 2)).toBe(1);
  });

  it("is 0 before surgery", () => {
    expect(weekStreak([], SURGERY, "2026-07-01", 2)).toBe(0);
  });
});

describe("painTrend", () => {
  it("gives one point per day with the highest exercise pain", () => {
    const sessions: Session[] = [{ id: 1, date: "2026-12-14" }];
    const entries: Entry[] = [
      { sessionId: 1, exerciseId: 1, sets: 1, load: { kind: "none" }, pain: 2 },
      { sessionId: 1, exerciseId: 2, sets: 1, load: { kind: "none" }, pain: 4 },
    ];
    const points = painTrend([{ date: "2026-12-15", painRest: 1 }], sessions, entries, TODAY, 30);
    expect(points).toHaveLength(30);
    expect(points[0].date).toBe("2026-11-16");
    expect(points.at(-1)).toEqual({ date: TODAY, rest: 1, exercise: null });
    expect(points.at(-2)).toEqual({ date: "2026-12-14", rest: null, exercise: 4 });
  });
});

describe("weeklySets", () => {
  it("totals sets per post-op week", () => {
    const sessions: Session[] = [
      { id: 1, date: "2026-12-10" },
      { id: 2, date: "2026-12-04" },
    ];
    const entries: Entry[] = [
      { sessionId: 1, exerciseId: 1, sets: 3, load: { kind: "none" } },
      { sessionId: 1, exerciseId: 2, sets: 2, load: { kind: "none" } },
      { sessionId: 2, exerciseId: 1, sets: 4, load: { kind: "none" } },
    ];
    const out = weeklySets(sessions, entries, SURGERY, TODAY, 3);
    expect(out).toEqual([
      { week: 19, sets: 0 },
      { week: 20, sets: 4 },
      { week: 21, sets: 5 },
    ]);
  });
});

describe("exerciseProgress", () => {
  it("tracks heaviest load and most reps per day", () => {
    const ex: Exercise = { id: 7, name: "Band ER", category: "cuff", measure: "load", archived: false };
    const sessions: Session[] = [
      { id: 1, date: "2026-12-01" },
      { id: 2, date: "2026-12-08" },
    ];
    const entries: Entry[] = [
      { sessionId: 2, exerciseId: 7, sets: 3, reps: 12, load: { kind: "band", color: "Red" } },
      { sessionId: 1, exerciseId: 7, sets: 3, reps: 15, load: { kind: "band", color: "Yellow" } },
      { sessionId: 1, exerciseId: 8, sets: 3, reps: 20, load: { kind: "lb", value: 50 } },
    ];
    expect(exerciseProgress(ex, sessions, entries, DEFAULT_BANDS)).toEqual([
      { date: "2026-12-01", load: 3.0, reps: 15 },
      { date: "2026-12-08", load: 3.7, reps: 12 },
    ]);
  });
});

describe("per-set entries", () => {
  const ex: Exercise = { id: 7, name: "Rows", category: "pull", measure: "load", archived: false };
  const mixed: Entry = {
    sessionId: 1,
    exerciseId: 7,
    sets: 2,
    load: { kind: "none" },
    setList: [
      { load: { kind: "lb", value: 10 }, reps: 12 },
      { load: { kind: "lb", value: 12.5 }, reps: 8 },
    ],
  };

  it("charts the heaviest set and the most reps", () => {
    expect(exerciseProgress(ex, [{ id: 1, date: "2026-12-01" }], [mixed], DEFAULT_BANDS)).toEqual([
      { date: "2026-12-01", load: 12.5, reps: 12 },
    ]);
  });

  it("labels mixed sets one by one and matching sets together", () => {
    expect(setsLabel(mixed, "load")).toBe("10 lb × 12, 12.5 lb × 8");
    expect(setsLabel({ sets: 3, reps: 12, load: { kind: "band", color: "Red" } }, "load")).toBe("3 × 12, Red band");
    expect(setsLabel({ sets: 3, seconds: 20, load: { kind: "none" } }, "seconds")).toBe("3 × 20s");
  });
});

describe("strengthSeries", () => {
  it("compares the repaired side with the other side", () => {
    const out = strengthSeries(
      [{ date: "2026-12-01", repaired: { kind: "band", color: "Yellow" }, other: { kind: "band", color: "Red" } }],
      DEFAULT_BANDS,
    );
    expect(out[0].percent).toBe(81);
  });

  it("skips checks it can't convert", () => {
    expect(
      strengthSeries([{ date: "2026-12-01", repaired: { kind: "none" }, other: { kind: "lb", value: 5 } }], DEFAULT_BANDS),
    ).toEqual([]);
  });
});

describe("sets counted different ways", () => {
  it("labels each set by what was recorded, not by the exercise's current setting", () => {
    const load = { kind: "none" as const };
    expect(setsLabel({ sets: 3, reps: 12, load }, "yards")).toBe("3 × 12");
    expect(setsLabel({ sets: 2, load, setList: [{ distance: 40, unit: "yards" }, { distance: 40, unit: "yards" }] }, "feet")).toBe("2 × 40 yd");
    expect(measureOf([{ reps: 12 }], "yards")).toBe("reps");
  });
});
