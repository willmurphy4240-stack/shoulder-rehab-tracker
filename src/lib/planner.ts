import { entrySets, summarizeSets } from "./stats";
import type { DraftEntry } from "./db";
import type { Band, Entry, Measure, SetRecord } from "./types";

/** Set columns across the page, like a printed log. */
export const COLUMNS = 5;
const DEFAULT_SETS = 3;

export interface PlannerRow {
  exerciseId: number;
  /** What's been recorded, by set column. Blank columns are empty objects. */
  sets: SetRecord[];
  /** Last time's sets, shown in grey */
  last: SetRecord[];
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

export const amountKey = (m: Measure): "reps" | "seconds" => (m === "seconds" ? "seconds" : "reps");

const isRecorded = (s: SetRecord | undefined) =>
  s !== undefined && (s.load !== undefined || s.reps !== undefined || s.seconds !== undefined);

export const recordedSets = (row: PlannerRow) => row.sets.filter(isRecorded);

/** Sets the page expects: as many as last time, or three for something new. */
export const expectedSets = (row: PlannerRow) => row.last.length || DEFAULT_SETS;

export const isDone = (row: PlannerRow) => recordedSets(row).length >= expectedSets(row);

/** Columns to draw: always full rows of five, with a spare row once five are used. */
export function columnCount(row: PlannerRow): number {
  const lastUsed = row.sets.reduce((n, s, i) => (isRecorded(s) ? i + 1 : n), 0);
  const need = Math.max(row.last.length, lastUsed >= COLUMNS && lastUsed % COLUMNS === 0 ? lastUsed + 1 : lastUsed, 1);
  return Math.ceil(need / COLUMNS) * COLUMNS;
}

/**
 * The grey value for a blank cell: last time's value for that set, unless the
 * weight was changed on the previous set today, which then carries forward.
 */
export function suggestion(row: PlannerRow, set: number, measure: Measure): SetRecord {
  const key = amountKey(measure);
  const prev = set > 0 ? row.sets[set - 1] : undefined;
  const last = row.last[set];
  const changed = prev?.load !== undefined && JSON.stringify(prev.load) !== JSON.stringify(row.last[set - 1]?.load);
  return {
    load: changed ? prev!.load : (last?.load ?? prev?.load),
    [key]: last?.[key] ?? prev?.[key],
  };
}

/** Where "Next" goes. Bodyweight and timed exercises skip the weight box. */
export function nextCell(rows: PlannerRow[], cell: Cell, measureOf: (exerciseId: number) => Measure): Cell | null {
  const row = rows[cell.row];
  if (cell.field === "load") return { ...cell, field: "amount" };
  const firstField = (i: number, set: number): CellField => {
    const usesLoad = (s?: SetRecord) => s?.load !== undefined && s.load.kind !== "none";
    const r = rows[i];
    return measureOf(r.exerciseId) === "load" || usesLoad(r.last[set]) || usesLoad(r.sets[set - 1]) ? "load" : "amount";
  };
  if (cell.set + 1 < expectedSets(row)) return { row: cell.row, set: cell.set + 1, field: firstField(cell.row, cell.set + 1) };
  for (let i = cell.row + 1; i < rows.length; i++) {
    if (isDone(rows[i])) continue;
    const blank = Array.from({ length: expectedSets(rows[i]) }, (_, n) => n).find((n) => !isRecorded(rows[i].sets[n])) ?? 0;
    return { row: i, set: blank, field: firstField(i, blank) };
  }
  return null;
}

/** Fills every blank box with last time's values, keeping anything already recorded. */
export function fillFromLast(row: PlannerRow): PlannerRow {
  const n = Math.max(row.last.length, row.sets.length);
  return { ...row, sets: Array.from({ length: n }, (_, i) => ({ ...row.last[i], ...row.sets[i] })) };
}

export function rowFromEntry(entry: Entry, last?: Entry): PlannerRow {
  return {
    exerciseId: entry.exerciseId,
    sets: entrySets(entry),
    last: last ? entrySets(last) : [],
    rir: entry.rir,
    pain: entry.pain,
    note: entry.note,
  };
}

/** Rows with something written on them, ready to save. */
export function toEntries(rows: PlannerRow[], bands: Band[]): DraftEntry[] {
  return rows
    .filter((r) => recordedSets(r).length > 0 || r.pain !== undefined || r.rir !== undefined || r.note)
    .map((r) => ({
      exerciseId: r.exerciseId,
      ...summarizeSets(recordedSets(r), bands),
      rir: r.rir,
      pain: r.pain,
      note: r.note || undefined,
    }));
}

/** Changes one box, padding skipped columns with blanks. */
export function setValue(row: PlannerRow, set: number, patch: SetRecord): PlannerRow {
  const sets = Array.from({ length: Math.max(row.sets.length, set + 1) }, (_, i) => ({ ...row.sets[i] }));
  const next = { ...sets[set], ...patch };
  for (const k of Object.keys(next) as Array<keyof SetRecord>) if (next[k] === undefined) delete next[k];
  sets[set] = next;
  return { ...row, sets };
}
