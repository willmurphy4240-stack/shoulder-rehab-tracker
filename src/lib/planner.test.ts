import { describe, expect, it } from "vitest";
import { DEFAULT_BANDS } from "./defaults";
import { columnCount, fillFromLast, isDone, nextCell, setValue, suggestion, toEntries, type PlannerRow } from "./planner";
import type { Load, Measure } from "./types";

const lb = (value: number): Load => ({ kind: "lb", value });
const row = (patch: Partial<PlannerRow> = {}): PlannerRow => ({ exerciseId: 1, sets: [], last: [], ...patch });
const last = [
  { load: lb(5), reps: 12 },
  { load: lb(7.5), reps: 10 },
];

describe("suggestion", () => {
  it("uses last time's value for the same set", () => {
    const r = row({ last, sets: [{ load: lb(5), reps: 12 }] });
    expect(suggestion(r, 1, "load")).toEqual({ load: lb(7.5), reps: 10 });
  });
  it("carries a changed weight forward", () => {
    const r = row({ last, sets: [{ load: lb(10), reps: 12 }] });
    expect(suggestion(r, 1, "load")).toEqual({ load: lb(10), reps: 10 });
  });
  it("is empty for a brand new exercise", () => {
    expect(suggestion(row(), 0, "load")).toEqual({ load: undefined, reps: undefined });
  });
});

describe("nextCell", () => {
  const measures: Record<number, Measure> = { 1: "load", 2: "reps" };
  const m = (id: number) => measures[id];
  const rows = [row({ last }), row({ exerciseId: 2, last: [{ reps: 10 }] })];
  it("goes weight, reps, next set, next exercise, then stops", () => {
    expect(nextCell(rows, { row: 0, set: 0, field: "load" }, m)).toEqual({ row: 0, set: 0, field: "amount" });
    expect(nextCell(rows, { row: 0, set: 0, field: "amount" }, m)).toEqual({ row: 0, set: 1, field: "load" });
    expect(nextCell(rows, { row: 0, set: 1, field: "amount" }, m)).toEqual({ row: 1, set: 0, field: "amount" });
    expect(nextCell(rows, { row: 1, set: 0, field: "amount" }, m)).toBeNull();
  });
  it("skips exercises that are already done", () => {
    const done = [rows[0], fillFromLast(rows[1])];
    expect(isDone(done[1])).toBe(true);
    expect(nextCell(done, { row: 0, set: 1, field: "amount" }, m)).toBeNull();
  });
});

describe("editing", () => {
  it("fills blanks from last time without touching recorded boxes", () => {
    expect(fillFromLast(row({ last, sets: [{ load: lb(6) }] })).sets).toEqual([
      { load: lb(6), reps: 12 },
      { load: lb(7.5), reps: 10 },
    ]);
  });
  it("saves only rows and sets with something in them", () => {
    const r = setValue(row({ last }), 1, { load: lb(8), reps: 9 });
    const out = toEntries([r, row({ exerciseId: 2, last })], DEFAULT_BANDS);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ sets: 1, reps: 9, load: lb(8), setList: [{ load: lb(8), reps: 9 }] });
  });
  it("clears a box", () => {
    const r = setValue(setValue(row(), 0, { reps: 9 }), 0, { reps: undefined });
    expect(toEntries([r], DEFAULT_BANDS)).toEqual([]);
  });
  it("draws five columns, and ten once five are used", () => {
    expect(columnCount(row())).toBe(5);
    expect(columnCount(row({ sets: Array(5).fill({ reps: 1 }) }))).toBe(10);
  });
});
