import { describe, expect, it } from "vitest";
import { addDays } from "./dates";
import { AB_CIRCUIT, bestSet, blockWeek, canPush, compareBest, currentPlan, pushWeek, DEFAULT_PLAN as plan, isLightWeek, lastLift, liftChanges, liftProgress, longRunMiles, nextTarget, plannedDay, runTarget, swapItem, withMeasure, type PlanItem } from "./plan";
import type { TrainingLog } from "./training";
import type { SetRecord } from "./types";

const TODAY = "2026-12-22";
const lb = (value: number, reps: number): SetRecord => ({ load: { kind: "lb", value }, reps });
const bench = plan.lists.upper[0];

describe("the week", () => {
  it("matches the split, with PT two days on and one off", () => {
    const days = Array.from({ length: 7 }, (_, i) => plannedDay(plan, addDays("2026-12-28", i)));
    expect(days.map((d) => d.type)).toEqual(["lower", "speed", "upper", "medium", "back", "long", null]);
    expect(days.map((d) => d.pt)).toEqual(["strength", "mobility", null, "strength", "mobility", null, null]);
  });
  it("moves the rest of the week a day later, and back again", () => {
    const week = (p: typeof plan, monday: string) => Array.from({ length: 7 }, (_, i) => plannedDay(p, addDays(monday, i)));
    const travel = week(plan, "2026-12-21");
    expect(travel.map((d) => d.type)).toEqual(["lower", null, "speed", "upper", "medium", "back", "long"]);
    expect(travel.map((d) => d.pt)).toEqual(["strength", null, "mobility", null, "strength", "mobility", null]);
    expect(plannedDay(plan, "2026-12-28").type).toBe("lower");
    expect(week(pushWeek(plan, "2026-12-22", false), "2026-12-21")[1].type).toBe("speed");
    expect(week(pushWeek(plan, "2027-01-07", true), "2027-01-04").map((d) => d.type)).toEqual(["lower", "speed", "upper", null, "medium", "back", "long"]);
    expect(canPush(plan, "2026-12-23")).toBe(false);
    expect(canPush(plan, "2027-01-05")).toBe(true);
    expect(canPush(plan, "2027-03-16")).toBe(false);
  });
  it("counts 13 weeks to race day", () => {
    expect(blockWeek(plan, "2026-12-21")).toBe(1);
    expect(blockWeek(plan, "2027-03-20")).toBe(13);
    expect(blockWeek(plan, "2027-03-22")).toBeNull();
  });
  it("cuts back every 4th week, and in race week", () => {
    const light = Array.from({ length: 20 }, (_, i) => i + 1).filter((w) => isLightWeek(plan, addDays("2026-12-21", (w - 1) * 7)));
    expect(light).toEqual([4, 8, 12, 13, 16, 20]);
    const miles = (monday: string) => (["medium", "long"] as const).reduce((n, t) => n + (runTarget(plan, t, monday, [], TODAY)?.miles ?? 0), 0);
    expect(miles("2027-01-11")).toBeLessThan(miles("2027-01-04") * 0.8);
    expect(miles("2027-02-08")).toBeLessThan(miles("2027-02-01") * 0.8);
  });
});

describe("long runs", () => {
  const saved = (mi: number) => ({ ...plan, longestRunMi: mi });
  const all = (logs: TrainingLog[], p = plan, today = TODAY) => Array.from({ length: 13 }, (_, i) => longRunMiles(p, i + 1, logs, today));
  it("never jumps more than 10% past the longest recent run before race day", () => {
    for (const start of [2, 3, 5, 6.5, 8, 11]) {
      const miles = all([], saved(start));
      for (let i = 0; i < 12; i++) expect(miles[i]).toBeLessThanOrEqual(Math.max(...(i < 4 ? [start] : []), ...miles.slice(Math.max(0, i - 4), i)) * 1.1 + 1e-9);
      expect(Math.max(...miles)).toBeLessThanOrEqual(13.1);
      expect(miles[12]).toBe(13.1);
    }
  });
  it("builds from 5 miles", () => {
    expect(all([])).toEqual([5.5, 6, 6.5, 4.75, 7, 7.5, 8.25, 6, 9, 9.75, 10.5, 6.25, 13.1]);
  });
  it("adjusts to what was really run", () => {
    const logs: TrainingLog[] = [{ date: "2026-12-19", type: "long", distanceMi: 8 }];
    expect(all(logs)[0]).toBe(8.75);
    const missed: TrainingLog[] = [{ date: "2027-01-16", type: "long", distanceMi: 4 }];
    expect(longRunMiles(plan, 6, missed, "2027-01-26")).toBe(4.25);
  });
  it("isn't cut short by logging a shorter speed day", () => {
    const speed: TrainingLog[] = [{ date: "2026-12-22", type: "speed", distanceMi: 3.5 }];
    expect(all(speed)).toEqual(all([]));
  });
  it("puts the course run two weeks out", () => {
    expect(runTarget(plan, "long", "2027-03-06", [], TODAY)?.title).toContain("Bearathon route");
  });
});

describe("tempo runs", () => {
  const run = (date: string, extra: Partial<TrainingLog> = {}): TrainingLog => ({ id: 1, date, type: "tempo", done: true, ...extra });
  const title = (date: string, logs: TrainingLog[]) => runTarget(plan, "tempo", date, logs, TODAY)?.title;
  it("steps up with each one done, not with the calendar", () => {
    expect(title("2026-12-23", [])).toMatch(/^2 × 10 min/);
    expect(title("2027-01-06", [])).toMatch(/^2 × 10 min/);
    expect(title("2027-01-06", [run("2026-12-23")])).toMatch(/^2 × 12 min/);
    expect(title("2026-12-23", [run("2026-12-23")])).toMatch(/^2 × 10 min/);
    expect(title("2027-02-17", Array.from({ length: 9 }, () => run("2027-01-06")))).toMatch(/^30 min/);
  });
  it("is shorter in a light week", () => {
    expect(title("2027-01-13", [run("2026-12-23")])).toMatch(/^2 × 8 min/);
  });
});

describe("nextTarget", () => {
  it("starts dumbbell bench at 20 lb for 4 sets", () => {
    expect(nextTarget(bench, undefined, false).sets).toEqual(Array(4).fill(lb(20, 8)));
  });
  it("adds a rep until the top of the range, then weight", () => {
    expect(nextTarget(bench, { sets: [lb(20, 12), lb(20, 11), lb(20, 10), lb(20, 9)] }, false).sets.map((s) => s.reps)).toEqual([12, 12, 11, 10]);
    const up = nextTarget(bench, { sets: Array(4).fill(lb(20, 12)) }, false);
    expect(up.sets).toEqual(Array(4).fill(lb(22.5, 8)));
  });
  it("doesn't add weight after a short session", () => {
    expect(nextTarget(bench, { sets: [lb(20, 12)] }, false).sets).toEqual(Array(4).fill(lb(20, 12)));
  });
  it("keeps different weights per set", () => {
    const item: PlanItem = { ...bench, sets: 2 };
    expect(nextTarget(item, { sets: [lb(30, 12), lb(25, 12)] }, false).sets).toEqual([lb(32.5, 8), lb(27.5, 8)]);
  });
  it("backs off for pain, even in a light week", () => {
    expect(nextTarget(bench, { sets: Array(4).fill(lb(25, 12)), pain: 4 }, false).sets).toEqual(Array(4).fill(lb(22.5, 8)));
    expect(nextTarget(bench, { sets: Array(4).fill(lb(25, 12)), pain: 5 }, true).sets).toEqual(Array(3).fill(lb(22.5, 8)));
  });
  it("drops a set in a light week", () => {
    expect(nextTarget(bench, { sets: Array(4).fill(lb(25, 12)) }, true).sets).toEqual(Array(3).fill(lb(25, 8)));
  });
});

describe("lastLift", () => {
  it("reads older logs and skips light weeks", () => {
    const logs: TrainingLog[] = [
      { id: 1, date: "2027-01-06", type: "upper", exercises: [{ name: "dumbbell bench ", sets: 4, reps: 10, weightLb: 25 }] },
      { id: 2, date: "2027-01-13", type: "upper", exercises: [{ name: "Dumbbell bench", setList: [lb(25, 8)] }] },
    ];
    expect(lastLift(plan, "Dumbbell bench", logs, "2027-01-20")?.reps).toBe(10);
  });
});

describe("counting by distance", () => {
  const lunges = plan.lists.lower.find((i) => i.name === "Walking lunges")!;
  const reps = { sets: [{ load: { kind: "lb" as const, value: 30 }, reps: 12 }, { load: { kind: "lb" as const, value: 30 }, reps: 12 }] };
  it("keeps the weight and starts a new range after switching from reps", () => {
    const yards = withMeasure(lunges, "yards");
    expect(nextTarget(yards, reps, false).sets[0]).toEqual({ load: { kind: "lb", value: 30 }, distance: 20, unit: "yards" });
    expect(nextTarget(yards, { sets: [{ distance: 25, unit: "yards" }, { distance: 25, unit: "yards" }] }, false).sets[0]).toEqual({ distance: 30, unit: "yards" });
    expect(withMeasure(yards, "load")).toEqual(lunges);
  });
  it("never mixes units on a chart, and says so", () => {
    const logs: TrainingLog[] = [
      { id: 1, date: "2026-12-14", type: "lower", exercises: [{ name: "Walking lunges", sets: 2, reps: 12, weightLb: 30 }] },
      { id: 2, date: "2026-12-21", type: "lower", exercises: [{ name: "Walking lunges", measure: "yards", setList: [{ distance: 40, unit: "yards" }] }] },
    ];
    expect(liftProgress("Walking lunges", logs)).toMatchObject({ measure: "yards", mixed: true, data: [{ load: 30, reps: null }, { reps: 40 }] });
  });
});

describe("swapping", () => {
  const next = { ...plan.lists.lower[0], name: "Leg press" };
  it("replaces, or sits after an exercise that was already recorded", () => {
    const names = (keep: boolean) => swapItem(plan.lists.lower, "Belt squat", next, keep).slice(0, 2).map((i) => i.name);
    expect(names(false)).toEqual(["Leg press", "Hack squat"]);
    expect(names(true)).toEqual(["Belt squat", "Leg press"]);
  });
});

describe("moving to the PT protocol", () => {
  const named = (...names: string[]) => names.map((name) => ({ ...plan.lists.ptStrength[0], name }));
  const starter = named("Band external rotation", "Side-lying external rotation", "Prone Y raises", "Serratus punch");
  it("replaces an untouched starter list and nothing else", () => {
    const mine = named("What my PT gave me");
    const lower = plan.lists.lower.slice(1);
    const now = currentPlan({ ...plan, lists: { ...plan.lists, lower, ptStrength: starter, ptMobility: mine } });
    expect(now.lists.ptStrength).toEqual(plan.lists.ptStrength);
    expect(now.lists.ptMobility).toEqual(mine);
    expect(now.lists.lower).toEqual(lower);
  });
  it("leaves a starter list alone once it was edited", () => {
    const edited = starter.slice(1);
    expect(currentPlan({ ...plan, lists: { ...plan.lists, ptStrength: edited } }).lists.ptStrength).toEqual(edited);
  });
});

describe("seeing improvement", () => {
  const day = (id: number, date: string, sets: SetRecord[]): TrainingLog => ({ id, date, type: "lower", exercises: [{ name: "Belt squat", measure: "load", setList: sets }] });
  it("goes by the best set, whatever the warm-ups were", () => {
    expect(bestSet([lb(90, 12), lb(250, 8), lb(135, 12)], "load")).toEqual(lb(250, 8));
    expect(compareBest([lb(250, 9)], [lb(90, 12), lb(250, 8)], "load")).toBe("up");
    expect(compareBest([lb(225, 8)], [lb(250, 8)], "load")).toBe("down");
    expect(compareBest([{ reps: 12 }], [{ reps: 12 }], "reps")).toBe("same");
    expect(compareBest([{ load: { kind: "lb", value: 200 } }], [lb(100, 8)], "load")).toBeNull();
    expect(compareBest([lb(20, 8)], [{ reps: 15 }], "load")).toBeNull();
  });
  it("doesn't call a recovery week a step back", () => {
    const logs = [day(1, "2026-12-28", [lb(245, 8)]), day(2, "2027-01-04", [lb(250, 8)]), day(3, "2027-01-11", [lb(250, 5)])];
    expect(liftChanges(plan, logs)).toMatchObject([{ name: "Belt squat", date: "2027-01-04", change: "up", before: { date: "2026-12-28" } }]);
    expect(liftChanges(plan, logs.slice(0, 1))).toMatchObject([{ change: null, before: undefined }]);
  });
});

describe("the ab circuit", () => {
  const { circuit: _circuit, ...before } = plan;
  const item = (name: string): PlanItem => ({ ...plan.lists.lower[0], name });
  const saved = { ...before, lists: { ...plan.lists, lower: [item("Belt squat"), item("Cable crunch")], upper: [item("Dumbbell bench")], back: [item("Pallof press"), item("Dumbbell curl")] } };
  const names = (p: typeof plan, l: "lower" | "upper" | "back") => p.lists[l].map((i) => i.name);
  it("takes the ab exercise's place in a saved plan, and adds none where there wasn't one", () => {
    const now = currentPlan(saved);
    expect(names(now, "lower")).toEqual(["Belt squat", "Ab circuit"]);
    expect(names(now, "upper")).toEqual(["Dumbbell bench"]);
    expect(names(now, "back")).toEqual(["Ab circuit", "Dumbbell curl"]);
  });
  it("stays out once swapped back", () => {
    const back = { ...currentPlan(saved), lists: saved.lists };
    expect(names(currentPlan(back), "lower")).toEqual(["Belt squat", "Cable crunch"]);
  });
  it("is one round in a recovery week and repeats otherwise", () => {
    expect(nextTarget(AB_CIRCUIT, undefined, true).sets).toEqual([{ reps: 72 }]);
    expect(nextTarget(AB_CIRCUIT, { sets: [{ reps: 72 }, { reps: 72 }] }, false).sets).toEqual([{ reps: 72 }, { reps: 72 }]);
  });
});
