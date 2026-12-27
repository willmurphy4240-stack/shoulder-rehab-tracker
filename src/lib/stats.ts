import { addDays, dateRange, postOpDay, weekAndDay, type ISODate } from "./dates";
import type { Band, Checkin, DistanceUnit, Entry, Exercise, Load, Measure, Rom, Session, SetRecord, StrengthCheck } from "./types";

/** Converts a load to approximate lb using the band table (null when unknown). */
export function loadToLb(load: Load, bands: Band[]): number | null {
  if (load.kind === "lb") return load.value;
  if (load.kind === "band") {
    const band = bands.find((b) => b.color.toLowerCase() === load.color.toLowerCase());
    return band ? band.lb : null;
  }
  return null;
}

export function loadLabel(load: Load): string {
  if (load.kind === "lb") return `${load.value} lb`;
  if (load.kind === "band") return `${load.color} band`;
  return "Bodyweight";
}

/** An entry's sets one by one; older entries expand to identical sets. */
export function entrySets(e: Pick<Entry, "sets" | "reps" | "seconds" | "load" | "setList">): SetRecord[] {
  if (e.setList) return e.setList;
  return Array.from({ length: e.sets || 0 }, () => ({ load: e.load, reps: e.reps, seconds: e.seconds }));
}

/** The summary fields saved with an entry: set count, most reps/seconds, heaviest load. */
export function summarizeSets(list: SetRecord[], bands: Band[]): Pick<Entry, "sets" | "reps" | "seconds" | "load" | "setList"> {
  const most = (values: Array<number | undefined>) => {
    const known = values.filter((v): v is number => v !== undefined);
    return known.length ? Math.max(...known) : undefined;
  };
  let load: Load = { kind: "none" };
  for (const s of list) {
    if (!s.load || s.load.kind === "none") continue;
    if (load.kind === "none" || (loadToLb(s.load, bands) ?? 0) > (loadToLb(load, bands) ?? 0)) load = s.load;
  }
  return { sets: list.length, reps: most(list.map((s) => s.reps)), seconds: most(list.map((s) => s.seconds)), load, setList: list };
}

export const UNIT_SHORT: Record<DistanceUnit, string> = { yards: "yd", meters: "m", feet: "ft" };
export const isDistance = (m: Measure | undefined): m is DistanceUnit => m === "yards" || m === "meters" || m === "feet";

/** A set's number in the given measure, or undefined if it was counted another way. */
export function amountOf(s: SetRecord | undefined, measure: Measure): number | undefined {
  if (isDistance(measure)) return s?.unit === measure ? s.distance : undefined;
  return measure === "seconds" ? s?.seconds : s?.reps;
}

/** A number as saved on a set. Clearing it clears the unit too. */
export function amountPatch(measure: Measure, n: number | undefined): SetRecord {
  if (isDistance(measure)) return { distance: n, unit: n === undefined ? undefined : measure };
  return measure === "seconds" ? { seconds: n } : { reps: n };
}

/** How recorded sets were counted, whatever the exercise uses now. */
export function measureOf(sets: SetRecord[], fallback: Measure): Measure {
  if (sets.some((s) => amountOf(s, fallback) !== undefined)) return fallback;
  const unit = sets.find((s) => s.distance !== undefined)?.unit;
  if (unit) return unit;
  if (sets.some((s) => s.reps !== undefined)) return sets.some((s) => s.load && s.load.kind !== "none") ? "load" : "reps";
  return sets.some((s) => s.seconds !== undefined) ? "seconds" : fallback;
}

export const measureLabel = (m: Measure) => (isDistance(m) ? `Distance (${UNIT_SHORT[m]})` : m === "seconds" ? "Seconds" : "Reps");

function amountLabel(s: SetRecord, measure: Measure = "reps"): string {
  const m = measureOf([s], measure);
  return `${amountOf(s, m) ?? "–"}${isDistance(m) ? ` ${UNIT_SHORT[m]}` : m === "seconds" ? "s" : ""}`;
}

/** "3 × 12, 10 lb" when every set matches, else "10 lb × 12, 12.5 lb × 10". */
/** One set, e.g. "250 lb × 8". */
export function setLabel(s: SetRecord, measure?: Measure): string {
  const amount = amountLabel(s, measure);
  return s.load && s.load.kind !== "none" ? `${loadLabel(s.load)} × ${amount}` : amount;
}

export function setsLabel(e: Pick<Entry, "sets" | "reps" | "seconds" | "load" | "setList">, measure?: Measure): string {
  const parts = entrySets(e).map((s) => ({
    amount: amountLabel(s, measure),
    load: s.load && s.load.kind !== "none" ? loadLabel(s.load) : "",
  }));
  if (!parts.length) return "No sets";
  const [first] = parts;
  if (parts.every((p) => p.amount === first.amount && p.load === first.load))
    return `${parts.length} × ${first.amount}${first.load && `, ${first.load}`}`;
  return parts.map((p) => (p.load ? `${p.load} × ${p.amount}` : p.amount)).join(", ");
}

/** Keeps each set on one line when a list of sets wraps. */
export const keepSetsTogether = (label: string) => label.split(", ").map((part) => part.replaceAll(" ", "\u00a0")).join(", ");

/** Sessions in the 7 days ending today (today and the 6 days before). */
export function sessionsLast7Days(sessions: Session[], today: ISODate): number {
  const start = addDays(today, -6);
  return new Set(sessions.filter((s) => s.date >= start && s.date <= today).map((s) => s.id)).size;
}

/**
 * Streak in post-op weeks: consecutive weeks that hit the weekly target,
 * counting back from last week. The current week counts once it hits target,
 * and never breaks the streak while it is still in progress.
 */
export function weekStreak(
  sessions: Session[],
  surgeryDate: ISODate,
  today: ISODate,
  target: number,
): number {
  const current = weekAndDay(postOpDay(surgeryDate, today));
  if (!current || target <= 0) return 0;
  const perWeek = new Map<number, number>();
  for (const s of sessions) {
    const wd = weekAndDay(postOpDay(surgeryDate, s.date));
    if (!wd || s.date > today) continue;
    perWeek.set(wd.week, (perWeek.get(wd.week) ?? 0) + 1);
  }
  let streak = (perWeek.get(current.week) ?? 0) >= target ? 1 : 0;
  for (let w = current.week - 1; w >= 0; w--) {
    if ((perWeek.get(w) ?? 0) >= target) streak++;
    else break;
  }
  return streak;
}

export interface PainPoint {
  date: ISODate;
  rest: number | null;
  exercise: number | null;
}

/** One point per day: rest pain from the check-in, exercise pain = highest entry that day. */
export function painTrend(
  checkins: Checkin[],
  sessions: Session[],
  entries: Entry[],
  today: ISODate,
  days = 30,
): PainPoint[] {
  const start = addDays(today, -(days - 1));
  const restByDate = new Map(checkins.map((c) => [c.date, c.painRest ?? null]));
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const maxPain = new Map<ISODate, number>();
  for (const e of entries) {
    const date = sessionDate.get(e.sessionId);
    if (!date || e.pain === undefined || e.pain === null) continue;
    maxPain.set(date, Math.max(maxPain.get(date) ?? 0, e.pain));
  }
  return dateRange(start, today).map((date) => ({
    date,
    rest: restByDate.get(date) ?? null,
    exercise: maxPain.get(date) ?? null,
  }));
}

export interface WeeklySets {
  week: number;
  sets: number;
}

/** Total sets per post-op week, for the last `weeks` weeks up to today. */
export function weeklySets(
  sessions: Session[],
  entries: Entry[],
  surgeryDate: ISODate,
  today: ISODate,
  weeks = 12,
): WeeklySets[] {
  const current = weekAndDay(postOpDay(surgeryDate, today));
  if (!current) return [];
  const weekOfSession = new Map<number | undefined, number>();
  for (const s of sessions) {
    const wd = weekAndDay(postOpDay(surgeryDate, s.date));
    if (wd) weekOfSession.set(s.id, wd.week);
  }
  const totals = new Map<number, number>();
  for (const e of entries) {
    const w = weekOfSession.get(e.sessionId);
    if (w === undefined) continue;
    totals.set(w, (totals.get(w) ?? 0) + (e.sets || 0));
  }
  const first = Math.max(0, current.week - weeks + 1);
  const out: WeeklySets[] = [];
  for (let w = first; w <= current.week; w++) out.push({ week: w, sets: totals.get(w) ?? 0 });
  return out;
}

export interface ExercisePoint {
  date: ISODate;
  /** Heaviest load that day, in approximate lb */
  load: number | null;
  /** Most reps (or seconds) in a set that day */
  reps: number | null;
}

export function exerciseProgress(
  exercise: Exercise,
  sessions: Session[],
  entries: Entry[],
  bands: Band[],
): ExercisePoint[] {
  const sessionDate = new Map(sessions.map((s) => [s.id, s.date]));
  const byDate = new Map<ISODate, ExercisePoint>();
  for (const e of entries) {
    if (e.exerciseId !== exercise.id) continue;
    const date = sessionDate.get(e.sessionId);
    if (!date) continue;
    const point = byDate.get(date) ?? { date, load: null, reps: null };
    for (const s of entrySets(e)) {
      const lb = s.load ? loadToLb(s.load, bands) : null;
      if (lb !== null) point.load = Math.max(point.load ?? 0, lb);
      const amount = amountOf(s, exercise.measure);
      if (amount !== undefined) point.reps = Math.max(point.reps ?? 0, amount);
    }
    byDate.set(date, point);
  }
  return [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
}

export interface RomPoint extends Rom {
  date: ISODate;
}

export function romSeries(checkins: Checkin[]): RomPoint[] {
  return checkins
    .filter((c) => c.rom && Object.values(c.rom).some((v) => typeof v === "number"))
    .map((c) => ({ date: c.date, ...c.rom }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

export interface StrengthPoint {
  date: ISODate;
  /** Repaired side as a percent of the other side */
  percent: number;
  repairedLb: number;
  otherLb: number;
}

export function strengthSeries(checks: StrengthCheck[], bands: Band[]): StrengthPoint[] {
  const out: StrengthPoint[] = [];
  for (const c of checks) {
    const r = loadToLb(c.repaired, bands);
    const o = loadToLb(c.other, bands);
    if (r === null || o === null || o <= 0) continue;
    out.push({ date: c.date, percent: Math.round((r / o) * 100), repairedLb: r, otherLb: o });
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : 1));
}
