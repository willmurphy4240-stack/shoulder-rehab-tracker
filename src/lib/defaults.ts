import type { Band, Exercise, Milestone, Settings } from "./types";

/**
 * TheraBand-style color order, light to heavy. The lb numbers are rough pull
 * values used only to compare one band with another; edit them in Settings to
 * match the bands you actually use (brands differ).
 */
export const DEFAULT_BANDS: Band[] = [
  { color: "Yellow", lb: 3.0, hex: "#FACC15" },
  { color: "Red", lb: 3.7, hex: "#EF4444" },
  { color: "Green", lb: 4.6, hex: "#22C55E" },
  { color: "Blue", lb: 5.8, hex: "#3B82F6" },
  { color: "Black", lb: 7.3, hex: "#404040" },
  { color: "Silver", lb: 10.2, hex: "#A3A3A3" },
  { color: "Gold", lb: 14.2, hex: "#D4A017" },
];

export function defaultSettings(surgeryDate: string): Settings {
  return {
    id: "settings",
    surgeryDate,
    side: "right",
    repairType: "other",
    weeklyTarget: 5,
    theme: "paper",
    romGoals: {},
    bands: DEFAULT_BANDS,
  };
}

export const SEED_EXERCISES: Exercise[] = [
  { name: "Pendulums", category: "mobility", measure: "seconds", archived: false },
  { name: "Table slides", category: "mobility", measure: "reps", archived: false },
  { name: "Cane flexion", category: "mobility", measure: "reps", archived: false },
  { name: "Scapular squeezes", category: "scapular", measure: "reps", archived: false },
  { name: "Isometric external rotation", category: "isometric", measure: "seconds", archived: false },
  { name: "Isometric internal rotation", category: "isometric", measure: "seconds", archived: false },
  { name: "Band external rotation", category: "cuff", measure: "load", archived: false },
  { name: "Band internal rotation", category: "cuff", measure: "load", archived: false },
  { name: "Band rows", category: "pull", measure: "load", archived: false },
  { name: "Side-lying external rotation", category: "cuff", measure: "load", archived: false },
  { name: "Prone T raises", category: "scapular", measure: "reps", archived: false },
  { name: "Prone Y raises", category: "scapular", measure: "reps", archived: false },
  { name: "Wall push-ups", category: "push", measure: "reps", archived: false },
  { name: "Push-up plus", category: "push", measure: "reps", archived: false },
  { name: "Serratus punch", category: "push", measure: "load", archived: false },
];

export const SEED_MILESTONES: Milestone[] = [
  { kind: "sling_off", label: "Sling off", done: false },
  { kind: "first_pushup", label: "First full push-up", done: false },
  { kind: "return_lifting", label: "Return to lifting", done: false },
  { kind: "return_bjj", label: "Return to BJJ", done: false },
];
