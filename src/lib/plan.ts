import { addDays, daysBetween, type ISODate } from "./dates";
import { amountOf, amountPatch, isDistance, measureOf } from "./stats";
import { didRun, trainingWeek, type TrainingExercise, type TrainingLog, type TrainingType } from "./training";
import type { Load, Measure, SetRecord } from "./types";

/** One exercise in the weekly plan. */
export interface PlanItem {
  name: string;
  measure: Measure;
  sets: number;
  /** Rep (or second) range. Reach the top on every set, then add weight. */
  min: number;
  max: number;
  /** How much to add, in lb */
  step: number;
  startLb?: number;
  cue?: string;
  /** The cue is the workout itself, so it shows even when there's something else to say */
  keepCue?: boolean;
  /** Stand-ins when the equipment isn't there */
  swaps?: string[];
}

export type PtKind = "strength" | "mobility";
export type PlanList = "lower" | "upper" | "back" | "neck" | "ptStrength" | "ptMobility";

export interface Plan {
  id: "plan";
  race: { name: string; date: ISODate; miles: number; goalSeconds: number };
  /** The longest recent run and when that was entered. Counts like a logged run for 30 days. */
  longestRunMi: number;
  longestRunDate: ISODate;
  lists: Record<PlanList, PlanItem[]>;
  /** Weeks pushed back a day, by their Monday: the first day moved, or null once undone */
  pushed?: Record<ISODate, ISODate | null>;
  /** The ab circuit has taken the place of the first ab exercises */
  circuit?: boolean;
}

const lift = (name: string, sets: number, min: number, max: number, step: number, more: Partial<PlanItem> = {}): PlanItem => ({
  name, measure: "load", sets, min, max, step, ...more,
});

/** One round is all five moves; a set here is a round, and its reps are everything but the hold. */
export const AB_CIRCUIT: PlanItem = {
  name: "Ab circuit",
  measure: "reps",
  sets: 2,
  min: 72,
  max: 72,
  step: 0,
  cue: "One round is 72 reps: 20 dead bugs (10 a side), 20 bicycles (elbow to knee), 20 Russian twists, 12 leg raises at 45°, then a 30 sec hold at 6 inches",
  keepCue: true,
  swaps: ["Cable crunch", "Reverse crunch", "Pallof press", "Dead bug"],
};
/** The ab exercise each lifting day had before the circuit. */
const OLD_ABS: Partial<Record<PlanList, string>> = { lower: "Cable crunch", upper: "Reverse crunch", back: "Pallof press" };

export const DEFAULT_PLAN: Plan = {
  circuit: true,
  id: "plan",
  race: { name: "Bearathon", date: "2027-03-20", miles: 13.1, goalSeconds: 2 * 3600 },
  longestRunMi: 5,
  longestRunDate: "2026-12-19",
  lists: {
    lower: [
      lift("Belt squat", 3, 5, 8, 10, { cue: "Leave 2 reps in the tank", swaps: ["Leg press", "Smith machine squat", "Pendulum squat", "Goblet squat"] }),
      lift("Hack squat", 2, 8, 12, 10, { cue: "Leave 1 or 2 reps", swaps: ["Leg press", "Smith machine squat", "Bulgarian split squat"] }),
      lift("Walking lunges", 2, 10, 12, 5, { cue: "Reps are per leg", swaps: ["Bulgarian split squat", "Reverse lunges", "Step-ups"] }),
      lift("Seated leg curl", 2, 8, 12, 5, { cue: "Leave 1 rep", swaps: ["Lying leg curl", "Romanian deadlift"] }),
      AB_CIRCUIT,
    ],
    upper: [
      lift("Dumbbell bench", 4, 8, 12, 2.5, {
        startLb: 20,
        cue: "Palms facing in, elbows stop level with your body. Leave 2 or 3 reps",
        swaps: ["Push-ups", "Machine chest press", "Floor press"],
      }),
      lift("Single-arm triceps pulldown", 3, 10, 15, 2.5, { cue: "Reps are per arm", swaps: ["Rope pushdown"] }),
      lift("Single-arm cable lateral raise", 3, 12, 20, 2.5, { cue: "Stop at shoulder height. Leave 2 reps", swaps: ["Dumbbell lateral raise", "Machine lateral raise"] }),
      AB_CIRCUIT,
    ],
    back: [
      lift("Single-arm cable row", 3, 8, 12, 5, { cue: "Reps are per arm. Leave 1 or 2", swaps: ["Chest-supported row", "Machine row"] }),
      lift("Single-arm lat pulldown", 3, 8, 12, 5, { cue: "Pull in front, never behind the neck. Leave 2 reps", swaps: ["Neutral-grip pulldown", "Half-kneeling cable pulldown"] }),
      lift("Dumbbell curl", 3, 8, 12, 2.5, { cue: "Leave 2 reps", swaps: ["Cable curl", "Hammer curl"] }),
      AB_CIRCUIT,
    ],
    neck: [
      lift("Neck curl", 2, 15, 20, 2.5, { cue: "Slow and light. Stop for pain or tingling", swaps: ["Neck flexion, hand resistance"] }),
      lift("Neck extension", 2, 15, 20, 2.5, { cue: "Slow and light. Stop for pain or tingling", swaps: ["Neck extension, hand resistance"] }),
    ],
    // From the University Orthopedics Bankart protocol, phases V to VII. It gives no sets or reps; those are ours.
    ptStrength: [
      lift("Band external rotation", 3, 12, 15, 0, { cue: "Towel under your arm, elbow at your side" }),
      lift("Internal rotation with band", 3, 12, 15, 0, { cue: "Towel under your arm, elbow at your side" }),
      lift("Band scaption", 3, 10, 12, 0, { cue: "Thumbs up, arms slightly forward. Stop at 60°, below shoulder height", swaps: ["Band front raise to 60°", "Band side raise to 60°"] }),
      lift("Prone scapular retraction", 3, 10, 12, 0, { cue: "Face down, squeeze your shoulder blades. Light weight", swaps: ["Standing band row", "Scapular squeezes"] }),
      { name: "Push ups", measure: "reps", sets: 3, min: 10, max: 15, step: 0, cue: "Don't bend your elbows past 90°", swaps: ["Table push-ups", "Wall push-ups"] },
    ],
    ptMobility: [
      { name: "Pole raises 10 sec hold", measure: "reps", sets: 1, min: 10, max: 10, step: 0, cue: "Raise in front of you", swaps: ["Wall climbs", "Pulleys"] },
      { name: "Pole side extensions 10 sec hold", measure: "reps", sets: 1, min: 10, max: 10, step: 0, cue: "Raise out to the side", swaps: ["Pulleys"] },
      { name: "Pole external rotation", measure: "reps", sets: 1, min: 10, max: 10, step: 0, cue: "Elbow at your side. Match your other arm, don't force past it", swaps: ["Doorway stretch"] },
      { name: "Lacrosse ball clockwise", measure: "reps", sets: 2, min: 30, max: 30, step: 0, cue: "Ball on the wall, small circles", swaps: ["Ball on wall alphabet", "Body Blade"] },
      { name: "Lacrosse ball counter clockwise", measure: "reps", sets: 2, min: 30, max: 30, step: 0, cue: "Ball on the wall, small circles", swaps: ["Ball on wall alphabet", "Body Blade"] },
      lift("Band extension", 2, 12, 15, 0, { cue: "Straight arm, pull back to 30°. Light band", swaps: ["Standing band row"] }),
    ],
  },
};

/** The PT lists the app started with, before there was a protocol to follow. */
const STARTER_PT: Partial<Record<PlanList, string[]>> = {
  ptStrength: ["Band external rotation", "Side-lying external rotation", "Prone Y raises", "Serratus punch"],
  ptMobility: ["Table slides", "Cane flexion", "Band internal rotation", "Prone T raises"],
};

/** The saved plan, with any PT list that was never changed brought up to the current one. */
export function currentPlan(saved: Plan | undefined): Plan {
  if (!saved) return DEFAULT_PLAN;
  const lists = { ...saved.lists };
  for (const list of ["ptStrength", "ptMobility"] as const)
    if (lists[list].map((i) => i.name).join("|") === STARTER_PT[list]!.join("|")) lists[list] = DEFAULT_PLAN.lists[list];
  // Once only, so swapping the circuit back out sticks.
  if (!saved.circuit)
    for (const [list, old] of Object.entries(OLD_ABS) as [PlanList, string][])
      if (!lists[list].some((i) => sameName(i.name, AB_CIRCUIT.name))) lists[list] = lists[list].map((i) => (sameName(i.name, old) ? AB_CIRCUIT : i));
  return { ...saved, lists, circuit: true };
}

export const LIST_FOR: Partial<Record<TrainingType, PlanList>> = {
  lower: "lower", upper: "upper", back: "back", speed: "neck", medium: "neck",
};

/** Lifts where shoulder pain should steer the weight. */
export const usesShoulder = (type: TrainingType) => type === "upper" || type === "back";

/** PT runs two days on, one off from Monday, and starts over on Thursday. */
const PT_WEEK: Array<PtKind | null> = ["strength", "mobility", null, "strength", "mobility", null, null];

/** Travel week over Christmas 2026: Tuesday onward moved a day later. */
const PUSHED_WEEKS: Record<ISODate, ISODate> = { "2026-12-21": "2026-12-22" };

/** The day this week was pushed back from, if it was. */
export function pushedFrom(plan: Plan, date: ISODate): ISODate | null {
  const monday = trainingWeek(date)[0].date;
  const saved = plan.pushed?.[monday];
  return saved === undefined ? (PUSHED_WEEKS[monday] ?? null) : saved;
}

/** Pushes this day and the rest of its week a day later (Sunday's rest gives way), or undoes it. */
export const pushWeek = (plan: Plan, date: ISODate, on: boolean): Plan => ({
  ...plan,
  pushed: { ...plan.pushed, [trainingWeek(date)[0].date]: on ? date : null },
});

/** Race day can't move, and Sunday has nothing to push. */
export const canPush = (plan: Plan, date: ISODate) =>
  pushedFrom(plan, date) === null && plannedDay(plan, date).type !== null && trainingWeek(date)[0].date !== trainingWeek(plan.race.date)[0].date;

export function plannedDay(plan: Plan, date: ISODate): { type: TrainingType | null; pt: PtKind | null } {
  const from = pushedFrom(plan, date);
  if (date === from) return { type: null, pt: null };
  const source = from && date > from ? addDays(date, -1) : date;
  const week = trainingWeek(source);
  const i = week.findIndex((d) => d.date === source);
  return { type: week[i].plan?.id ?? null, pt: PT_WEEK[i] };
}

// ---- The race block: 13 weeks, counted back from race week ----

export const BLOCK_WEEKS = 13;
const COURSE_WEEK = 11;

const weekNumber = (plan: Plan, date: ISODate) => BLOCK_WEEKS - daysBetween(trainingWeek(date)[0].date, trainingWeek(plan.race.date)[0].date) / 7;

/** 1 to 13 inside the block, null outside it. */
export function blockWeek(plan: Plan, date: ISODate): number | null {
  const n = weekNumber(plan, date);
  return n >= 1 && n <= BLOCK_WEEKS ? n : null;
}

/** Three weeks of building, then one of recovery. Race week is light too. */
const isLight = (week: number) => week % 4 === 0 || week === BLOCK_WEEKS;

/** Recovery weeks carry on after the race. */
export function isLightWeek(plan: Plan, date: ISODate): boolean {
  const w = weekNumber(plan, date);
  return w >= 1 && isLight(w);
}

const SPEED: string[] = [
  "5 × 400 m at 8:20/mi, 90 sec easy between",
  "6 × 400 m at 8:20/mi, 90 sec easy between",
  "6 × 1 min uphill hard, walk or jog down",
  "4 × 400 m at 8:20/mi, 2 min easy between",
  "5 × 800 m at 8:25/mi, 2 min easy between",
  "3 × 1 mile at 8:45/mi, 2 min easy between",
  "8 × 1 min uphill hard, walk or jog down",
  "5 × 400 m at 8:20/mi, 2 min easy between",
  "2 × 2 miles at 9:00/mi, 3 min easy between",
  "4 × 1 mile at 8:45/mi, 2 min easy between",
  "4 miles straight at race pace, 9:05 to 9:10/mi",
  "3 × 1 mile at race pace, 2 min easy between",
  "4 × 400 m at race pace. Stay fresh",
];
/** Each tempo run is a little more than the last one done, whatever week it falls in. */
const TEMPO = ["2 × 10 min tempo, 2 min easy between", "2 × 12 min tempo, 2 min easy between", "20 min tempo without stopping", "3 × 10 min tempo, 2 min easy between", "25 min tempo without stopping", "30 min tempo without stopping"];
const EASY_MILES = [3, 3, 3.5, 2.5, 4, 4, 4.5, 3, 4.5, 5, 4, 3, 2];

const quarter = (n: number) => Math.floor(n * 4 + 1e-9) / 4;

/**
 * This block's long run for a week. Each one is at most 10% longer than the
 * longest run in the 30 days before it, using logged runs first and assuming
 * the plan is followed for weeks still to come.
 */
export function longRunMiles(plan: Plan, week: number, logs: readonly TrainingLog[], today: ISODate): number {
  const raceSaturday = trainingWeek(plan.race.date)[5].date;
  const saturday = (w: number) => addDays(raceSaturday, (w - BLOCK_WEEKS) * 7);
  const target = saturday(week);
  const runs = logs
    .filter((l) => l.distanceMi && l.date < target && l.date <= today)
    .map((l) => ({ date: l.date, mi: l.distanceMi! }));
  runs.push({ date: plan.longestRunDate, mi: plan.longestRunMi });
  let planned = plan.longestRunMi;
  for (let w = 1; w <= week; w++) {
    const sat = saturday(w);
    if (sat < today && w !== week) continue; // what actually happened is in the logs
    const recent = runs.filter((r) => r.date < sat && daysBetween(r.date, sat) <= 30).map((r) => r.mi);
    const longest = recent.length ? Math.max(...recent) : plan.longestRunMi;
    if (w === BLOCK_WEEKS) planned = plan.race.miles;
    else if (w === 12) planned = quarter(Math.min(longest * 0.6, 8));
    else if (isLight(w)) planned = quarter(longest * 0.75);
    else planned = Math.min(recent.length ? Math.max(quarter(longest * 1.1), quarter(longest)) : quarter(longest), plan.race.miles);
    runs.push({ date: sat, mi: planned });
  }
  return planned;
}

export interface RunTarget {
  title: string;
  detail: string;
  miles?: number;
}

export function runTarget(plan: Plan, type: TrainingType, date: ISODate, logs: readonly TrainingLog[], today: ISODate): RunTarget | null {
  if (type === "tempo") {
    const done = logs.filter((l) => l.type === "tempo" && l.date < date && didRun(l)).length;
    return {
      title: isLightWeek(plan, date) ? "2 × 8 min tempo, 2 min easy between" : TEMPO[Math.min(done, TEMPO.length - 1)],
      detail: "About 8:45 to 9:00/mi. You can say a short sentence, not hold a conversation. Jog 10 min before and after.",
    };
  }
  const w = blockWeek(plan, date);
  if (w === null) return null;
  if (type === "speed") return { title: SPEED[w - 1], detail: "Jog 1 mile before and after." };
  if (type === "medium") return { title: `${EASY_MILES[w - 1]} miles easy`, detail: "Slow enough to talk in full sentences, about 10:15 to 11:15/mi.", miles: EASY_MILES[w - 1] };
  if (type !== "long") return null;
  const miles = longRunMiles(plan, w, logs, today);
  if (w === BLOCK_WEEKS)
    return { title: `${plan.race.name}, ${plan.race.miles} miles, 7:00 AM`, detail: "Goal 9:09/mi average. Go by effort up the hills and take the time back on the flats.", miles };
  if (w === COURSE_WEEK)
    return { title: `${plan.race.name} route in Waco`, detail: `Run ${miles} miles of it easy${miles < plan.race.miles ? ", then walk the rest" : ""}. Learn the Cameron Park hills.`, miles };
  const detail = w === 10 ? "Easy, then the last 2 miles at 9:09." : w >= 6 && !isLight(w) ? "Easy pace on the hilliest route you can find." : "Easy pace. Walk breaks are fine.";
  return { title: `${miles} miles easy`, detail, miles };
}

// ---- Lifting targets ----

export interface Target {
  sets: SetRecord[];
  why?: string;
}

const blank = (item: PlanItem, n: number, load?: Load): SetRecord[] =>
  Array.from({ length: n }, () => ({ ...(load ? { load } : {}), ...amountPatch(item.measure, item.min) }));

/**
 * Today's numbers from last time's. Hit the top of the range on every set and
 * the weight goes up; otherwise aim for one more rep. Pain of 4 or more takes
 * a step back, and light weeks drop a set.
 */
export function nextTarget(item: PlanItem, last: { sets: SetRecord[]; pain?: number } | undefined, light: boolean): Target {
  const n = light ? Math.max(1, item.sets - 1) : item.sets;
  if (!last?.sets.length)
    return { sets: blank(item, n, item.startLb !== undefined ? { kind: "lb", value: item.startLb } : undefined), why: item.startLb === undefined && item.measure === "load" ? "First time: pick a weight you could do 2 more reps with" : undefined };

  const amountIn = (s: SetRecord) => amountOf(s, item.measure);
  const more = isDistance(item.measure) ? 5 : 1;
  const from = Array.from({ length: n }, (_, i) => last.sets[i] ?? last.sets[last.sets.length - 1]);
  const shift = (load: Load | undefined, by: number): Load | undefined =>
    load?.kind === "lb" ? { kind: "lb", value: Math.max(0, load.value + by) } : load;
  const make = (by: number, amount: (s: SetRecord) => number) => from.map((s) => ({ ...(s.load ? { load: shift(s.load, by) } : {}), ...amountPatch(item.measure, amount(s)) }));

  if (last.pain !== undefined && last.pain >= 4) return { sets: make(-item.step, () => item.min), why: `Pain was ${last.pain} last time, so go lighter` };
  if (light) return { sets: make(0, () => item.min), why: `Recovery week: ${n} ${n === 1 ? "set" : "sets"}, same weight, stop well short of tired` };
  const full = last.sets.length >= item.sets && last.sets.every((s) => (amountIn(s) ?? 0) >= item.max);
  if (full && item.step > 0 && last.sets.every((s) => s.load?.kind === "lb")) return { sets: make(item.step, () => item.min), why: `Up ${item.step} lb: you hit ${item.max} on every set` };
  return { sets: make(0, (s) => Math.min(item.max, Math.max(item.min, (amountIn(s) ?? item.min - more) + more))) };
}

/** A logged lift's sets; logs from earlier versions expand to identical sets. */
export function liftSets(e: TrainingExercise): SetRecord[] {
  if (e.setList) return e.setList;
  if (e.sets === undefined && e.reps === undefined && e.weightLb === undefined) return [];
  return Array.from({ length: e.sets ?? 1 }, () => ({
    ...(e.weightLb !== undefined ? { load: { kind: "lb" as const, value: e.weightLb } } : {}),
    ...(e.reps !== undefined ? { reps: e.reps } : {}),
  }));
}

const kindOf = (m: Measure) => (m === "load" ? "reps" : m);

/** The same exercise counted another way, with a sensible range for it. */
export function withMeasure(item: PlanItem, measure: Measure): PlanItem {
  if (kindOf(item.measure) === kindOf(measure)) return { ...item, measure };
  const usual = Object.values(DEFAULT_PLAN.lists).flat().find((i) => sameName(i.name, item.name) && kindOf(i.measure) === kindOf(measure));
  const [min, max] = usual ? [usual.min, usual.max] : measure === "feet" ? [50, 100] : isDistance(measure) ? [20, 40] : measure === "seconds" ? [20, 30] : [8, 12];
  return { ...item, measure, min, max };
}

/** Today's list with one exercise swapped. A recorded one stays, with its stand-in after it. */
export function swapItem(items: PlanItem[], old: string, next: PlanItem, keepOld: boolean): PlanItem[] {
  if (!items.some((i) => sameName(i.name, old))) return [...items, next];
  return items.flatMap((i) => (sameName(i.name, old) ? (keepOld ? [i, next] : [next]) : [i]));
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The most recent time a lift was done before this page, passing over light weeks when there's an earlier full one. */
export function lastLift(plan: Plan, name: string, logs: readonly TrainingLog[], date: ISODate, excludeId?: number): (TrainingExercise & { date: ISODate }) | undefined {
  const found = logs
    .filter((l) => l.date <= date && l.id !== excludeId)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0))
    .flatMap((l) => (l.exercises ?? []).filter((e) => sameName(e.name, name) && liftSets(e).length > 0).map((e) => ({ e: { ...e, date: l.date }, light: isLightWeek(plan, l.date) })));
  return (found.find((f) => !f.light) ?? found[0])?.e;
}

/**
 * How strong a set was, to compare one with another. Weight and reps combine as
 * an estimated one-rep max, so 250 × 8 beats 225 × 10. Undefined without an amount.
 */
function setScore(s: SetRecord, measure: Measure): number | undefined {
  const amount = amountOf(s, measure);
  if (!amount) return undefined;
  const weight = s.load?.kind === "lb" ? s.load.value : 0;
  if (!weight) return amount;
  return kindOf(measure) === "reps" ? weight * (1 + amount / 30) : weight * 10_000 + amount;
}
const weighted = (s: SetRecord) => s.load?.kind === "lb" && s.load.value > 0;

/** The strongest set. Weighted sets count ahead of bodyweight ones. */
export function bestSet(sets: readonly SetRecord[], measure: Measure): SetRecord | undefined {
  const usable = sets.filter((s) => setScore(s, measure) !== undefined);
  const pool = usable.some(weighted) ? usable.filter(weighted) : usable;
  return pool.reduce<SetRecord | undefined>((best, s) => (best && setScore(best, measure)! >= setScore(s, measure)! ? best : s), undefined);
}

/** Whether the best set went up, or null when the two can't be compared. */
export function compareBest(now: readonly SetRecord[], before: readonly SetRecord[], measure: Measure): "up" | "same" | "down" | null {
  const [a, b] = [bestSet(now, measure), bestSet(before, measure)];
  if (!a || !b || weighted(a) !== weighted(b)) return null;
  const by = setScore(a, measure)! - setScore(b, measure)!;
  return Math.abs(by) < 1e-9 ? "same" : by > 0 ? "up" : "down";
}

export interface LiftChange {
  name: string;
  measure: Measure;
  date: ISODate;
  best?: SetRecord;
  before?: { date: ISODate; best?: SetRecord };
  change: ReturnType<typeof compareBest>;
}

/** Every lift's latest day against the time before, newest first. Recovery weeks don't count as a step back. */
export function liftChanges(plan: Plan, logs: readonly TrainingLog[]): LiftChange[] {
  const byName = new Map<string, TrainingLog["exercises"] & object>();
  const dates = new Map<TrainingExercise, ISODate>();
  for (const l of [...logs].sort((a, b) => b.date.localeCompare(a.date) || (b.id ?? 0) - (a.id ?? 0)))
    for (const e of l.exercises ?? []) {
      if (!liftSets(e).length) continue;
      dates.set(e, l.date);
      const key = e.name.trim().toLowerCase();
      byName.set(key, [...(byName.get(key) ?? []), e]);
    }
  return [...byName.values()].map((all) => {
    const full = all.filter((e) => !isLightWeek(plan, dates.get(e)!));
    const [now, before] = full.length ? full : all;
    const sets = liftSets(now);
    const measure = measureOf(sets, now.measure ?? "reps");
    return {
      name: now.name.trim(),
      measure,
      date: dates.get(now)!,
      best: bestSet(sets, measure),
      before: before && { date: dates.get(before)!, best: bestSet(liftSets(before), measure) },
      change: before ? compareBest(sets, liftSets(before), measure) : null,
    };
  });
}

/** A lift over time, in the way it was last counted. `mixed` means some earlier sets were counted another way. */
export function liftProgress(name: string, logs: readonly TrainingLog[]) {
  const days = logs
    .flatMap((l) => (l.exercises ?? []).filter((e) => sameName(e.name, name)).map((e) => ({ date: l.date, sets: liftSets(e), measure: e.measure })))
    .filter((p) => p.sets.length)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = days[days.length - 1];
  const measure = latest ? measureOf(latest.sets, latest.measure ?? "reps") : "reps";
  const data = days.map(({ date, sets }) => {
      const loads = sets.flatMap((s) => (s.load?.kind === "lb" ? [s.load.value] : []));
      const amounts = sets.flatMap((s) => amountOf(s, measure) ?? []);
      return { date, load: loads.length ? Math.max(...loads) : null, reps: amounts.length ? Math.max(...amounts) : null };
    });
  return { data, measure, mixed: days.some((d) => kindOf(measureOf(d.sets, measure)) !== kindOf(measure)) };
}
