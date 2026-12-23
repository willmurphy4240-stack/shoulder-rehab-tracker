import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ExerciseChart } from "@/components/app/charts";
import { Card, Empty, Field, NumberInput } from "@/components/app/ui";
import { usePlan, useToday } from "@/hooks";
import { addDays, daysBetween, formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { blockWeek, BLOCK_WEEKS, liftProgress, longRunMiles, plannedDay, runTarget } from "@/lib/plan";
import { measureLabel } from "@/lib/stats";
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
                    <span className="text-muted-foreground">{formatDate(monday)}</span>
                    <span>
                      {day("long") ?? "Sun"}: {w === BLOCK_WEEKS ? race.name : `${longRunMiles(plan, w, logs, today)} mi${w === 11 ? " on the route" : ""}`}
                      <span className="block font-normal text-muted-foreground">{day("speed") ?? "Tue"}: {runTarget(plan, "speed", addDays(monday, 1), logs, today)?.title}</span>
                    </span>
                  </li>
                );
              })}
          </ol>
          <p className="border-t border-border pt-2 text-sm text-muted-foreground">Long runs adjust to the runs you log, and never grow more than 10% at a time.</p>
        </details>
      )}
      <details>
        <summary className="cursor-pointer py-2 text-[15px] font-medium">How the lifting works</summary>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>Grey numbers are today's target. Aim for one more rep than last time.</li>
          <li>Hit the top of the range on every set and the weight goes up next time.</li>
          <li>Shoulder pain of 4 or more takes the weight down a step.</li>
          <li>Weeks 5, 9, 12 and 13 are light: one less set, same weight.</li>
          <li>PT exercises repeat last time's numbers. Your PT decides when they get harder.</li>
        </ul>
      </details>
      <Link to="/hyrox" className="inline-block py-2 text-[15px] font-medium underline underline-offset-4">
        HYROX and run pace
      </Link>
    </Card>
  );
}

/** Weight and reps over time for one lift. */
export function LiftCard() {
  const logs = useLiveQuery(() => db.trainingLogs.toArray(), []);
  const [selected, setSelected] = useState("");
  const names = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const l of logs ?? []) for (const e of l.exercises ?? []) byKey.set(e.name.trim().toLowerCase(), e.name.trim());
    return [...byKey.values()].sort();
  }, [logs]);
  if (!logs) return null;
  const name = names.includes(selected) ? selected : names[0];
  const progress = name ? liftProgress(name, logs) : null;
  return (
    <Card
      title="Lifts"
      label="Lift progress"
      action={
        name && (
          <select aria-label="Lift" className="min-w-0 max-w-[65%] border-b border-foreground/60 bg-transparent py-2 text-sm" value={name} onChange={(e) => setSelected(e.target.value)}>
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        )
      }
    >
      {progress ? <ExerciseChart data={progress.data} repsLabel={measureLabel(progress.measure)} /> : <Empty>Log a lift to see it here.</Empty>}
      {progress?.mixed && <p className="mt-2 text-sm text-muted-foreground">Earlier sets were counted another way. They're all in History.</p>}
    </Card>
  );
}
