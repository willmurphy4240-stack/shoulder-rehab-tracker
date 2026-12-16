import { postOpDay, weekAndDay, type ISODate } from "./dates";

/** A phase starts at `startWeek` and lasts until the next phase starts. */
export interface Phase {
  number: number;
  name: string;
  startWeek: number;
}

export interface PhaseClearance {
  id?: number;
  phaseNumber: number;
  date: ISODate;
}

/**
 * Default phase table. The overlaps in the original spec were resolved so that
 * every week belongs to exactly one phase:
 * weeks 0-3, 4-5, 6-8, 9-11, 12-16, then 17+ (about month 4 onward).
 */
export const DEFAULT_PHASES: Phase[] = [
  { number: 1, name: "Protection", startWeek: 0 },
  { number: 2, name: "Protected motion", startWeek: 4 },
  { number: 3, name: "Early strength", startWeek: 6 },
  { number: 4, name: "Transitional", startWeek: 9 },
  { number: 5, name: "Strengthening", startWeek: 12 },
  { number: 6, name: "Return to sport", startWeek: 17 },
];

export function sortPhases(phases: Phase[]): Phase[] {
  return [...phases].sort((a, b) => a.startWeek - b.startWeek || a.number - b.number);
}

/** The phase whose start week is the latest one at or before `week`. */
export function estimatePhase(phases: Phase[], week: number): Phase | null {
  if (week < 0) return null;
  let found: Phase | null = null;
  for (const phase of sortPhases(phases)) {
    if (phase.startWeek <= week) found = phase;
  }
  return found;
}

/** Week range label for a phase, e.g. "Weeks 4-5" or "Week 17+". */
export function phaseWeekRange(phases: Phase[], phase: Phase): string {
  const sorted = sortPhases(phases);
  const next = sorted[sorted.findIndex((p) => p === phase || p.number === phase.number) + 1];
  if (!next) return `Week ${phase.startWeek}+`;
  const end = next.startWeek - 1;
  return end <= phase.startWeek ? `Week ${phase.startWeek}` : `Weeks ${phase.startWeek}-${end}`;
}

export interface PhaseStatus {
  /** Phase from the table for the current post-op week. */
  estimated: Phase | null;
  /** Latest PT clearance on or before today, if any. */
  clearance: PhaseClearance | null;
  /** Phase from the latest clearance, when it matches a row in the table. */
  cleared: Phase | null;
  /** What to show: a PT clearance overrides the estimate. */
  shown: Phase | null;
  source: "pt" | "estimate" | "none";
}

export function phaseStatus(
  phases: Phase[],
  clearances: PhaseClearance[],
  surgeryDate: ISODate,
  today: ISODate,
): PhaseStatus {
  const wd = weekAndDay(postOpDay(surgeryDate, today));
  const estimated = wd ? estimatePhase(phases, wd.week) : null;

  const valid = clearances
    .filter((c) => c.date <= today)
    .sort((a, b) => (a.date === b.date ? (b.id ?? 0) - (a.id ?? 0) : a.date < b.date ? 1 : -1));
  const clearance = valid[0] ?? null;
  const cleared = clearance ? (phases.find((p) => p.number === clearance.phaseNumber) ?? null) : null;

  if (cleared) return { estimated, clearance, cleared, shown: cleared, source: "pt" };
  if (estimated) return { estimated, clearance, cleared: null, shown: estimated, source: "estimate" };
  return { estimated, clearance, cleared: null, shown: null, source: "none" };
}
