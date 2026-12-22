import { addDays, daysBetween, type ISODate } from "./dates";

export const TRAINING_TYPES = [
  { id: "lower", label: "Lower body", kind: "strength" },
  { id: "medium", label: "Medium run", kind: "run" },
  { id: "upper", label: "Upper body", kind: "strength" },
  { id: "speed", label: "Speed run", kind: "run" },
  { id: "back", label: "Back", kind: "strength" },
  { id: "long", label: "Long run", kind: "run" },
  { id: "other", label: "Other workout", kind: "other" },
] as const;

export type TrainingType = (typeof TRAINING_TYPES)[number]["id"];
export type TrainingKind = (typeof TRAINING_TYPES)[number]["kind"];

export interface TrainingExercise {
  name: string;
  sets?: number;
  reps?: number;
  weightLb?: number;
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
}

export interface TrainingTemplate extends TrainingDetails {
  id?: number;
  name: string;
}

export function getTrainingType(type: TrainingType) {
  return TRAINING_TYPES.find((item) => item.id === type)!;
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
