import { amountOf, amountPatch, isDistance } from "./stats";
import type { Measure, SetRecord } from "./types";

/** Set columns across the page, like a printed log. */
export const COLUMNS = 5;
const DEFAULT_SETS = 3;

export interface PlannerRow {
  name: string;
  measure: Measure;
  /** The rehab library's id, for PT exercises */
  exerciseId?: number;
  /** What's been recorded, by set column. Blank columns are empty objects. */
  sets: SetRecord[];
  /** Today's numbers to aim for, shown in grey */
  target: SetRecord[];
  /** The line under the name: the goal and a tip */
  hint?: string;
  /** What was done last time, to beat */
  last?: { date: string; sets: SetRecord[] };
  rir?: number;
  pain?: number;
  note?: string;
}

export type CellField = "load" | "amount";
export interface Cell {
  row: number;
  set: number;
  field: CellField;
}

/** What the lower box is called */
export const amountName = (m: Measure) => (isDistance(m) ? "distance" : m === "seconds" ? "seconds" : "reps");

const isRecorded = (s: SetRecord | undefined) =>
  s !== undefined && (s.load !== undefined || s.reps !== undefined || s.seconds !== undefined || s.distance !== undefined);

export const recordedSets = (row: PlannerRow) => row.sets.filter(isRecorded);

/** Sets the page expects: as many as planned, or three for something new. */
export const expectedSets = (row: PlannerRow) => row.target.length || DEFAULT_SETS;

/** Whether one tap can fill the row: every set needs an amount, and a weight if it uses one. */
export const canFill = (row: PlannerRow) =>
  row.target.length > 0 && row.target.every((s) => amountOf(s, row.measure) !== undefined && (row.measure !== "load" || s.load !== undefined));

export const isDone = (row: PlannerRow) => recordedSets(row).length >= expectedSets(row);

/** Columns to draw: always full rows of five, with a spare row once five are used. */
export function columnCount(row: PlannerRow): number {
  const lastUsed = row.sets.reduce((n, s, i) => (isRecorded(s) ? i + 1 : n), 0);
  const need = Math.max(row.target.length, row.last?.sets.length ?? 0, lastUsed >= COLUMNS && lastUsed % COLUMNS === 0 ? lastUsed + 1 : lastUsed, 1);
  return Math.ceil(need / COLUMNS) * COLUMNS;
}

/**
 * The grey value for a blank cell: the target for that set, unless the
 * weight was changed on the previous set today, which then carries forward.
 */
export function suggestion(row: PlannerRow, set: number): SetRecord {
  const prev = set > 0 ? row.sets[set - 1] : undefined;
  const last = row.target[set];
  const changed = prev?.load !== undefined && JSON.stringify(prev.load) !== JSON.stringify(row.target[set - 1]?.load);
  return {
    load: changed ? prev!.load : (last?.load ?? prev?.load),
    ...amountPatch(row.measure, amountOf(last, row.measure) ?? amountOf(prev, row.measure)),
  };
}

/** Lifts and distances (sleds, carries) start at the weight box. */
export const usesWeight = (m: Measure) => m === "load" || isDistance(m);

/** Where "Next" goes. Bodyweight and timed exercises skip the weight box. */
export function nextCell(rows: PlannerRow[], cell: Cell): Cell | null {
  const row = rows[cell.row];
  if (cell.field === "load") return { ...cell, field: "amount" };
  const firstField = (i: number, set: number): CellField => {
    const usesLoad = (s?: SetRecord) => s?.load !== undefined && s.load.kind !== "none";
    const r = rows[i];
    return usesWeight(r.measure) || usesLoad(r.target[set]) || usesLoad(r.sets[set - 1]) ? "load" : "amount";
  };
  if (cell.set + 1 < expectedSets(row)) return { row: cell.row, set: cell.set + 1, field: firstField(cell.row, cell.set + 1) };
  for (let i = cell.row + 1; i < rows.length; i++) {
    if (isDone(rows[i])) continue;
    const blank = Array.from({ length: expectedSets(rows[i]) }, (_, n) => n).find((n) => !isRecorded(rows[i].sets[n])) ?? 0;
    return { row: i, set: blank, field: firstField(i, blank) };
  }
  return null;
}

/** Fills every blank box with the target, keeping anything already recorded. */
export function fillFromTarget(row: PlannerRow): PlannerRow {
  const n = Math.max(row.target.length, row.sets.length);
  return { ...row, sets: Array.from({ length: n }, (_, i) => ({ ...row.target[i], ...row.sets[i] })) };
}

/** Rows with something written on them. */
export const writtenRows = (rows: PlannerRow[]) =>
  rows.filter((r) => recordedSets(r).length > 0 || r.pain !== undefined || r.rir !== undefined || r.note);

/** Changes one box, padding skipped columns with blanks. */
export function setValue(row: PlannerRow, set: number, patch: SetRecord): PlannerRow {
  const sets = Array.from({ length: Math.max(row.sets.length, set + 1) }, (_, i) => ({ ...row.sets[i] }));
  const next = { ...sets[set], ...patch };
  for (const k of Object.keys(next) as Array<keyof SetRecord>) if (next[k] === undefined) delete next[k];
  sets[set] = next;
  return { ...row, sets };
}

/** Counts a row another way. Numbers already written on this page keep their value and take the new unit. */
export function convertRow(row: PlannerRow, measure: Measure): PlannerRow {
  return {
    ...row,
    measure,
    sets: row.sets.map((s) => {
      const n = amountOf(s, row.measure);
      const { reps: _reps, seconds: _seconds, distance: _distance, unit: _unit, ...rest } = s;
      return n === undefined ? s : { ...rest, ...amountPatch(measure, n) };
    }),
  };
}
