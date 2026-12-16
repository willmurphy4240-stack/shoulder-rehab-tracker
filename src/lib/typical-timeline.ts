/**
 * Reference timeline from published post-op guidelines, for comparison only.
 * Every number here was checked against the source text. These are not advice:
 * the surgeon's and PT's plan always comes first.
 */

export interface TimelineSource {
  label: string;
  url: string;
}

export interface TypicalMilestone {
  id: string;
  label: string;
  /** Typical range, in weeks post-op (inclusive) */
  fromWeek: number;
  toWeek: number | null;
  detail: string;
  sources: TimelineSource[];
}

export const HSS_SLAP: TimelineSource = {
  label: "HSS: SLAP Type II repair guidelines",
  url: "https://www.hss.edu/files/HSSRehabilitationClinicalGuidelines-Shoulder-SuperiorLabrumAnteriorToPosterior-SLAP-TypeIIRepair-Post-operative.pdf",
};

export const HSS_ANTERIOR: TimelineSource = {
  label: "HSS: Anterior stabilization (Bankart) guidelines",
  url: "https://www.hss.edu/files/HSSRehabilitationClinicalGuidelines-Shoulder-AnteriorStabilization-Post-Operative.pdf",
};

export const TYPICAL_MILESTONES: TypicalMilestone[] = [
  {
    id: "sling",
    label: "Sling off",
    fromWeek: 3,
    toWeek: 3,
    detail: "Both HSS guidelines list a sling for 3 weeks, as per surgeon guidelines.",
    sources: [HSS_SLAP, HSS_ANTERIOR],
  },
  {
    id: "cuff",
    label: "Rotator cuff strengthening starts",
    fromWeek: 5,
    toWeek: 6,
    detail: "Rotator cuff isotonics begin in weeks 5 to 6 after an arthroscopic repair (week 6 if open).",
    sources: [HSS_SLAP],
  },
  {
    id: "foundation",
    label: "Foundational strength phase",
    fromWeek: 6,
    toWeek: 15,
    detail: "Phase 3 runs weeks 6 to 15: scapular work, prone T/I/Y/W raises and cuff strength.",
    sources: [HSS_SLAP],
  },
  {
    id: "full-flexion",
    label: "Full overhead reach (180°)",
    fromWeek: 9,
    toWeek: 12,
    detail: "Flexion 160° to 180° by weeks 7 to 9, and 180° by weeks 9 to 12.",
    sources: [HSS_SLAP],
  },
  {
    id: "plyo",
    label: "Plyometrics",
    fromWeek: 16,
    toWeek: 19,
    detail: "Phase 4 adds plyometric and endurance drills over about 4 weeks, once motion is full.",
    sources: [HSS_SLAP],
  },
  {
    id: "sport",
    label: "Interval sport program",
    fromWeek: 22,
    toWeek: null,
    detail:
      "Interval sports programs start at about 5 months; full return follows symptom-free progression. Neither guideline gives a date for grappling or BJJ specifically.",
    sources: [HSS_SLAP],
  },
];

export type TimelineState = "past" | "now" | "ahead";

export function timelineState(m: TypicalMilestone, week: number): TimelineState {
  if (m.toWeek !== null && week > m.toWeek) return "past";
  if (week >= m.fromWeek) return "now";
  return "ahead";
}

export function rangeLabel(m: TypicalMilestone): string {
  if (m.toWeek === null) return `Week ${m.fromWeek}+`;
  if (m.toWeek === m.fromWeek) return `Week ${m.fromWeek}`;
  return `Weeks ${m.fromWeek}-${m.toWeek}`;
}
