import { didRun, formatPace, getTrainingType, TRAINING_TYPES, type TrainingLog } from "./training";

export const RUN_TYPES = TRAINING_TYPES.filter((type) => type.kind === "run");
export type RunType = (typeof RUN_TYPES)[number]["id"];

export function summarizeTrainingWeek(entries: readonly TrainingLog[], hyroxOnly: boolean) {
  const totals = { strength: 0, run: 0, other: 0, distanceMi: 0, total: 0, tagged: 0 };
  for (const entry of entries) {
    if (hyroxOnly && entry.hyrox !== true) continue;
    const kind = getTrainingType(entry.type).kind;
    if (kind === "run" && !didRun(entry)) continue;
    totals[kind] += 1;
    totals.total += 1;
    if (entry.hyrox === true) totals.tagged += 1;
    if (kind === "run" && typeof entry.distanceMi === "number" && Number.isFinite(entry.distanceMi) && entry.distanceMi > 0) {
      totals.distanceMi += entry.distanceMi;
    }
  }
  return totals;
}

export function recentRunPaces(entries: readonly TrainingLog[], type: RunType, today: string, hyroxOnly: boolean) {
  return entries.flatMap((entry) => {
    if (entry.type !== type || entry.date > today || (hyroxOnly && entry.hyrox !== true)) return [];
    const { distanceMi, durationSeconds } = entry;
    if (!distanceMi || !Number.isFinite(distanceMi) || distanceMi <= 0 || !durationSeconds || !Number.isFinite(durationSeconds) || durationSeconds <= 0) return [];
    const pace = formatPace(distanceMi, durationSeconds);
    return pace ? [{ id: entry.id, date: entry.date, distanceMi, pace }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0)).slice(0, 5);
}
