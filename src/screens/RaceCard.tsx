import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ExerciseChart } from "@/components/app/charts";
import { Card, Empty, Field, NumberInput } from "@/components/app/ui";
import { usePlan, useToday } from "@/hooks";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { blockWeek, BLOCK_WEEKS, isLightWeek, liftChanges, liftProgress, longRunMiles, plannedDay, runTarget } from "@/lib/plan";
import { measureLabel, setLabel } from "@/lib/stats";
import { trainingWeek } from "@/lib/training";
import { cn } from "@/lib/utils";

/** The race countdown and the run plan, week by week. */
export function RaceCard() {
  const today = useToday();
  const plan = usePlan();
  const logs = useLiveQuery(() => db.trainingLogs.toArray(), []);
  if (!plan || !logs) return null;
  const { race } = plan;
  const days = daysBetween(today, race.date);
  const now = blockWeek(plan, today);
  const pace = race.goalSeconds / 13.1094;
  const raceMonday = trainingWeek(race.date)[0].date;

  return (
    <Card title={race.name} label={race.name} action={<span className="font-display text-[28px]">{days > 0 ? `${days} days` : days === 0 ? "Today" : "Done"}</span>}>
      <p className="text-sm text-muted-foreground">
        {formatDate(race.date, true)}. Under 2 hours is {Math.floor(pace / 60)}:{String(Math.floor(pace % 60)).padStart(2, "0")} a mile. It's hilly, so aim for the fitness to run about 9:00 on flat ground.
      </p>
      {days >= 0 && (
        <details className="mt-3">
          <summary className="cursor-pointer py-2 text-[15px] font-medium">Run plan, week by week</summary>
          <div className="my-2 max-w-60">
            <Field label="Longest run in the last month (miles)">
                <NumberInput value={plan.longestRunMi} step={0.5} min={1} ariaLabel="Longest run in the last month" onChange={(v) => v && v > 0 && db.plan.put({ ...plan, longestRunMi: Math.min(v, 13.1), longestRunDate: today })} />
            </Field>
          </div>
          <ol>
            {Array.from({ length: BLOCK_WEEKS }, (_, i) => i + 1)
              .filter((w) => now === null || w >= now)
              .map((w) => {
                const monday = addDays(raceMonday, (w - BLOCK_WEEKS) * 7);
                const day = (type: "speed" | "long") => {
                  const i = [0, 1, 2, 3, 4, 5, 6].find((n) => plannedDay(plan, addDays(monday, n)).type === type);
                  return i === undefined ? null : ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][i];
                };
                return (
                  <li key={w} className={cn("grid grid-cols-[64px_1fr] gap-3 border-t border-border py-2 text-sm", w === now && "font-semibold")}>
                    <span className="text-muted-foreground">
                      {formatDate(monday)}
                      {w < BLOCK_WEEKS && isLightWeek(plan, monday) && <span className="block text-xs">Recovery</span>}
                    </span>
                    <span>
                      {day("long") ?? "Sun"}: {w === BLOCK_WEEKS ? race.name : `${longRunMiles(plan, w, logs, today)} mi${w === 11 ? " on the route" : ""}`}
                      <span className="block font-normal text-muted-foreground">{day("speed") ?? "Tue"}: {runTarget(plan, "speed", addDays(monday, 1), logs, today)?.title}</span>
                    </span>
                  </li>
                );
              })}
          </ol>
          <p className="border-t border-border pt-2 text-sm text-muted-foreground">Long runs adjust to the runs you log, and never grow more than 10% at a time. Every 4th week is shorter so you can recover.</p>
        </details>
      )}
      <details>
        <summary className="cursor-pointer py-2 text-[15px] font-medium">How the lifting works</summary>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Grey numbers are today's target. Aim for one more rep than last time.</li>
          <li>Hit the top of the range on every set and the weight goes up next time.</li>
          <li>Shoulder pain of 4 or more takes the weight down a step.</li>
          <li>Every 4th week is for recovery: one less set of each lift, same weight, and shorter runs. Race week is light too.</li>
          <li>PT exercises repeat last time's numbers. Your PT decides when they get harder.</li>
        </ul>
      </details>
      <Link to="/hyrox" className="inline-block py-2 text-[15px] font-medium underline underline-offset-4">
        HYROX and run pace
      </Link>
    </Card>
  );
}

const CHANGE = { up: "Up", same: "Same", down: "Down" };

/** Each lift's best set against the time before, with a chart of the one picked. */
export function LiftCard() {
  const plan = usePlan();
  const logs = useLiveQuery(() => db.trainingLogs.toArray(), []);
  const [selected, setSelected] = useState("");
  const lifts = useMemo(() => (plan && logs ? liftChanges(plan, logs) : []), [plan, logs]);
  if (!plan || !logs) return null;
  const name = (lifts.find((l) => l.name === selected) ?? lifts[0])?.name;
  const progress = name ? liftProgress(name, logs) : null;
  return (
    <Card title="Lifts" label="Lift progress">
      {lifts.length > 0 && (
        <>
          <p className="mb-2 text-sm text-muted-foreground">Your best set, against the time before. Tap a lift to chart it.</p>
          <ul className="mb-4 border-b border-border">
            {lifts.map((l) => (
              <li key={l.name}>
                <button type="button" aria-pressed={l.name === name} className={cn("flex min-h-12 w-full items-center justify-between gap-3 border-t border-border py-2 text-left", l.name === name && "bg-accent")} onClick={() => setSelected(l.name)}>
                  <span className="min-w-0">
                    <span className="block text-[15px] font-medium">{l.name}</span>
                    <span className="block text-[13px] text-muted-foreground tabular-nums">
                      {formatDate(l.date)}: {l.best ? setLabel(l.best, l.measure) : "no reps recorded"}
                      {l.before?.best && `. ${formatDate(l.before.date)}: ${setLabel(l.before.best, l.measure)}`}
                    </span>
                  </span>
                  <span className={cn("shrink-0 text-sm", l.change === "up" ? "font-semibold" : "text-muted-foreground")}>{l.change ? CHANGE[l.change] : l.before ? "" : "First time"}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {progress ? <ExerciseChart data={progress.data} repsLabel={measureLabel(progress.measure)} /> : <Empty>Log a lift to see it here.</Empty>}
      {progress?.mixed && <p className="mt-2 text-sm text-muted-foreground">Earlier sets were counted another way. They're all in History.</p>}
    </Card>
  );
}
