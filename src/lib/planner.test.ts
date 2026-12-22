import { describe, expect, it } from "vitest";
import { canFill, columnCount, fillFromTarget, isDone, nextCell, setValue, suggestion, writtenRows, type PlannerRow } from "./planner";
import type { Load } from "./types";

const lb = (value: number): Load => ({ kind: "lb", value });
const row = (patch: Partial<PlannerRow> = {}): PlannerRow => ({ name: "Press", measure: "load", sets: [], target: [], ...patch });
const target = [
  { load: lb(5), reps: 12 },
  { load: lb(7.5), reps: 10 },
];

describe("suggestion", () => {
  it("uses the target for the same set", () => {
    const r = row({ target, sets: [{ load: lb(5), reps: 12 }] });
    expect(suggestion(r, 1)).toEqual({ load: lb(7.5), reps: 10 });
  });
  it("carries a changed weight forward", () => {
    const r = row({ target, sets: [{ load: lb(10), reps: 12 }] });
    expect(suggestion(r, 1)).toEqual({ load: lb(10), reps: 10 });
  });
  it("is empty for a brand new exercise", () => {
    expect(suggestion(row(), 0)).toEqual({ load: undefined, reps: undefined });
  });
});

describe("nextCell", () => {
  const rows = [row({ target }), row({ name: "Plank", measure: "reps", target: [{ reps: 10 }] })];
  it("goes weight, reps, next set, next exercise, then stops", () => {
    expect(nextCell(rows, { row: 0, set: 0, field: "load" })).toEqual({ row: 0, set: 0, field: "amount" });
    expect(nextCell(rows, { row: 0, set: 0, field: "amount" })).toEqual({ row: 0, set: 1, field: "load" });
    expect(nextCell(rows, { row: 0, set: 1, field: "amount" })).toEqual({ row: 1, set: 0, field: "amount" });
    expect(nextCell(rows, { row: 1, set: 0, field: "amount" })).toBeNull();
  });
  it("skips exercises that are already done", () => {
    const done = [rows[0], fillFromTarget(rows[1])];
    expect(isDone(done[1])).toBe(true);
    expect(nextCell(done, { row: 0, set: 1, field: "amount" })).toBeNull();
  });
});

describe("editing", () => {
  it("fills blanks from last time without touching recorded boxes", () => {
    expect(fillFromTarget(row({ target, sets: [{ load: lb(6) }] })).sets).toEqual([
      { load: lb(6), reps: 12 },
      { load: lb(7.5), reps: 10 },
    ]);
  });
  it("saves only rows with something in them", () => {
    const r = setValue(row({ target }), 1, { load: lb(8), reps: 9 });
    expect(writtenRows([r, row({ target })])).toEqual([r]);
  });
  it("clears a box", () => {
    expect(writtenRows([setValue(setValue(row(), 0, { reps: 9 }), 0, { reps: undefined })])).toEqual([]);
  });
  it("only fills in one tap when nothing is missing", () => {
    expect(canFill(row({ target }))).toBe(true);
    expect(canFill(row({ target: [{ reps: 8 }] }))).toBe(false);
  });
  it("draws five columns, and ten once five are used", () => {
    expect(columnCount(row())).toBe(5);
    expect(columnCount(row({ sets: Array(5).fill({ reps: 1 }) }))).toBe(10);
  });
});
