import type { ISODate } from "./dates";
import type { Phase, PhaseClearance } from "./phases";

export type { Phase, PhaseClearance };

export type Side = "left" | "right";
export type RepairType = "slap" | "bankart" | "posterior" | "other";
export type Category = "mobility" | "isometric" | "cuff" | "scapular" | "push" | "pull";
export type DistanceUnit = "yards" | "meters" | "feet";
/** reps, seconds (holds), load (reps with a band or weight), or a distance */
export type Measure = "reps" | "seconds" | "load" | DistanceUnit;
/** Older versions saved "dark" or "light"; both now open as paper. */
export type Theme = "paper" | "night";

export type Load =
  | { kind: "none" }
  | { kind: "lb"; value: number }
  | { kind: "band"; color: string };

export interface Rom {
  /** Flexion (arm raised forward), degrees */
  flexion?: number;
  /** External rotation with the elbow at the side */
  erSide?: number;
  /** External rotation at 90° abduction */
  er90?: number;
  /** Internal rotation */
  ir?: number;
}

export const ROM_FIELDS: Array<{ key: keyof Rom; label: string; short: string }> = [
  { key: "flexion", label: "Flexion", short: "Flex" },
  { key: "erSide", label: "External rotation at side", short: "ER side" },
  { key: "er90", label: "External rotation at 90°", short: "ER 90°" },
  { key: "ir", label: "Internal rotation", short: "IR" },
];

export interface Band {
  color: string;
  /** Approximate pull in lb, used to compare bands and sides */
  lb: number;
  hex: string;
}

export interface Settings {
  id: "settings";
  surgeryDate: ISODate;
  side: Side;
  repairType: RepairType;
  surgeon?: string;
  pt?: string;
  notes?: string;
  weeklyTarget: number;
  theme: Theme;
  romGoals: Rom;
  bands: Band[];
}

export interface Exercise {
  id?: number;
  name: string;
  category: Category;
  measure: Measure;
  allowedFromPhase?: number;
  archived: boolean;
}

export interface Session {
  id?: number;
  date: ISODate;
  note?: string;
  demo?: boolean;
}

/** One set. A missing field means it wasn't recorded. */
export interface SetRecord {
  load?: Load;
  reps?: number;
  seconds?: number;
  distance?: number;
  /** Saved with each distance, so changing an exercise later never relabels old sets */
  unit?: DistanceUnit;
}

export interface Entry {
  id?: number;
  sessionId: number;
  exerciseId: number;
  /**
   * Summary of the sets: how many, the most reps (or seconds) and the heaviest
   * load. Entries from older versions have only this, with no setList.
   */
  sets: number;
  reps?: number;
  seconds?: number;
  load: Load;
  /** Every set on its own, in order */
  setList?: SetRecord[];
  /** Reps in reserve, 0-5 */
  rir?: number;
  /** Pain during the exercise, 0-10 */
  pain?: number;
  note?: string;
}

export interface Checkin {
  date: ISODate;
  painRest?: number;
  painSleep?: number;
  rom?: Rom;
  demo?: boolean;
}

export interface StrengthCheck {
  id?: number;
  date: ISODate;
  /** One-arm external rotation load on the repaired side */
  repaired: Load;
  /** Same test on the other side */
  other: Load;
  demo?: boolean;
}

export type MilestoneKind =
  | "sling_off"
  | "first_pushup"
  | "return_lifting"
  | "return_bjj"
  | "pt_appointment"
  | "custom";

export interface Milestone {
  id?: number;
  kind: MilestoneKind;
  label: string;
  date?: ISODate;
  done: boolean;
  demo?: boolean;
}

export const REPAIR_LABELS: Record<RepairType, string> = {
  slap: "SLAP",
  bankart: "Anterior / Bankart",
  posterior: "Posterior",
  other: "Other / unknown",
};

export const CATEGORY_LABELS: Record<Category, string> = {
  mobility: "Mobility",
  isometric: "Isometric",
  cuff: "Cuff",
  scapular: "Scapular",
  push: "Push",
  pull: "Pull",
};

export const MEASURE_LABELS: Record<Measure, string> = {
  reps: "Reps",
  seconds: "Seconds",
  load: "Band / weight",
  yards: "Yards",
  meters: "Meters",
  feet: "Feet",
};
