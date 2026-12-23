import { addDays, daysBetween, type ISODate } from "./dates";
import type { Measure, SetRecord } from "./types";

export const TRAINING_TYPES = [
  { id: "lower", label: "Lower body", kind: "strength" },
  { id: "speed", label: "Speed run", kind: "run" },
  { id: "upper", label: "Upper body", kind: "strength" },
  // Saved as "medium" by earlier versions; kept so old runs stay with this day.
  { id: "medium", label: "Easy run", kind: "run" },
  { id: "back", label: "Back", kind: "strength" },
  { id: "long", label: "Long run", kind: "run" },
  // Added to a day by choice, so it stays after the six planned days.
  { id: "tempo", label: "Tempo run", kind: "run" },
  { id: "other", label: "Other workout", kind: "other" },
] as const;

export type TrainingType = (typeof TRAINING_TYPES)[number]["id"];
export type TrainingKind = (typeof TRAINING_TYPES)[number]["kind"];

export interface TrainingExercise {
  name: string;
  sets?: number;
  reps?: number;
  weightLb?: number;
  /** Every set on its own; older logs only have the summary above */
  setList?: SetRecord[];
  measure?: Measure;
  rir?: number;
  pain?: number;
  note?: string;
}

export interface TrainingDetails {
  type: TrainingType;
  exercises?: TrainingExercise[];
  distanceMi?: number;
  durationSeconds?: number;
  intervals?: string;
}

export interface TrainingLog extends TrainingDetails {
  id?: number;
  date: ISODate;
  note?: string;
  hyrox?: boolean;
  /** A run ticked off without distance or time */
  done?: boolean;
}

/** Neck work is saved with the day's run, so a run record alone doesn't mean the run happened. */
export const didRun = (l: TrainingLog) =>
  Boolean(l.done || l.distanceMi || l.durationSeconds || (l.id !== undefined && !l.exercises?.length));

export interface TrainingTemplate extends TrainingDetails {
  id?: number;
  name: string;
}

export function getTrainingType(type: TrainingType) {
  // Another device may be on a newer version with a type this one doesn't know.
  return TRAINING_TYPES.find((item) => item.id === type) ?? TRAINING_TYPES.find((item) => item.id === "other")!;
}

export function formatRunTime(seconds: number): string {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatPace(distance?: number, seconds?: number): string | undefined {
  return distance && seconds && Number.isFinite(seconds / distance) ? `${formatRunTime(seconds / distance)} /mi` : undefined;
}

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function trainingWeek(date: ISODate) {
  const sinceMonday = daysBetween("1970-01-05", date);
  const start = addDays(date, -((sinceMonday % 7 + 7) % 7));
  return weekdays.map((weekday, index) => ({
    weekday,
    date: addDays(start, index),
    plan: index < 6 ? TRAINING_TYPES[index] : null,
  }));
}
