import { describe, expect, it } from "vitest";
import { recentRunPaces, summarizeTrainingWeek } from "./hyrox";
import type { TrainingLog } from "./training";

const entries: TrainingLog[] = [
  { id: 1, date: "2026-12-21", type: "lower", distanceMi: 99 },
  { id: 2, date: "2026-12-22", type: "medium", distanceMi: 3, durationSeconds: 1500, hyrox: true },
  { id: 3, date: "2026-12-24", type: "speed", distanceMi: 2, durationSeconds: 940 },
  { id: 4, date: "2026-12-25", type: "other", note: "Sled push", hyrox: true },
  { id: 5, date: "2026-12-26", type: "long" },
];

describe("HYROX progress", () => {
  it("counts completed sessions separately and only sums run distance", () => {
    expect(summarizeTrainingWeek(entries, false)).toEqual({ strength: 1, run: 3, other: 1, distanceMi: 5, total: 5, tagged: 2 });
    expect(summarizeTrainingWeek(entries, true)).toEqual({ strength: 0, run: 1, other: 1, distanceMi: 3, total: 2, tagged: 2 });
  });

  it("doesn't count neck work alone as a run", () => {
    const neck: TrainingLog = { id: 9, date: "2026-12-22", type: "speed", exercises: [{ name: "Neck curl", sets: 2, reps: 15 }] };
    expect(summarizeTrainingWeek([neck], false).run).toBe(0);
    expect(summarizeTrainingWeek([{ ...neck, done: true }], false).run).toBe(1);
  });

  it("compares only the selected run type, most recent first and with complete pace data", () => {
    const runs: TrainingLog[] = [...entries,
      { id: 6, date: "2026-12-15", type: "medium", distanceMi: 3, durationSeconds: 1560 },
      { id: 7, date: "2026-12-23", type: "medium", distanceMi: 2 },
      { id: 8, date: "2026-12-29", type: "medium", distanceMi: 2, durationSeconds: 900 },
    ];
    expect(recentRunPaces(runs, "medium", "2026-12-27", false).map(({ id, pace }) => [id, pace])).toEqual([[2, "8:20 /mi"], [6, "8:40 /mi"]]);
    expect(recentRunPaces(runs, "medium", "2026-12-27", true).map(({ id }) => id)).toEqual([2]);
  });
});
