import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Card, Empty, PageHeader } from "@/components/app/ui";
import { useToday } from "@/hooks";
import { addDays, formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { recentRunPaces, RUN_TYPES, summarizeTrainingWeek, type RunType } from "@/lib/hyrox";
import { trainingWeek } from "@/lib/training";

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

export function HyroxProgress() {
  const today = useToday();
  const [weekOffset, setWeekOffset] = useState(0);
  const [runType, setRunType] = useState<RunType>("medium");
  const [hyroxOnly, setHyroxOnly] = useState(false);
  const week = trainingWeek(addDays(today, weekOffset * 7));
  const start = week[0].date;
  const end = week[6].date;
  const weeklyLogs = useLiveQuery(() => db.trainingLogs.where("date").between(start, end, true, true).toArray(), [start, end]);
  const runLogs = useLiveQuery(() => db.trainingLogs.where("[type+date]")
    .between([runType, Dexie.minKey], [runType, today], true, true).toArray(), [runType, today]);
  const totals = summarizeTrainingWeek((weeklyLogs ?? []).filter((entry) => entry.date >= start && entry.date <= end), hyroxOnly);
  const paces = recentRunPaces(runLogs ?? [], runType, today, hyroxOnly);

  return (
    <div className="space-y-5">
      <PageHeader title="HYROX and runs" subtitle="Weekly training and recent run pace" />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={hyroxOnly} onChange={(event) => setHyroxOnly(event.target.checked)} /> HYROX-tagged workouts only
      </label>

      <Card
        title={weekOffset === 0 ? "This week" : `${formatDate(start)} to ${formatDate(end)}`}
        action={
          <div className="flex">
            <button type="button" className="flex h-11 w-11 items-center justify-center" aria-label="Previous week" onClick={() => setWeekOffset((offset) => offset - 1)}><ChevronLeft size={19} /></button>
            <button type="button" className="flex h-11 w-11 items-center justify-center disabled:opacity-25" aria-label="Next week" disabled={weekOffset === 0} onClick={() => setWeekOffset((offset) => Math.min(0, offset + 1))}><ChevronRight size={19} /></button>
          </div>
        }
      >
        {weeklyLogs === undefined ? <Empty>Loading workouts…</Empty> : (
          <dl className="grid grid-cols-3 gap-4 text-sm">
            <div><dt className="label">Strength</dt><dd className="font-display text-[28px]">{totals.strength}</dd></div>
            <div><dt className="label">Runs</dt><dd className="font-display text-[28px]">{totals.run}</dd></div>
            <div><dt className="label">Miles</dt><dd className="font-display text-[28px]">{number.format(totals.distanceMi)}</dd></div>
          </dl>
        )}
        {totals.other > 0 && <p className="text-sm text-muted-foreground">{totals.other} other {totals.other === 1 ? "session" : "sessions"} (includes station practice)</p>}
        {!hyroxOnly && totals.tagged > 0 && <p className="text-sm text-muted-foreground">{totals.tagged} HYROX-tagged</p>}
      </Card>

      <Card
        title="Recent pace"
        action={
          <select aria-label="Run type" className="border-b border-foreground/60 bg-transparent py-2 text-sm" value={runType} onChange={(event) => setRunType(event.target.value as RunType)}>
            {RUN_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
          </select>
        }
      >
        {paces.length > 0 ? (
          <ul>
            {paces.map((run) => <li key={run.id} className="flex justify-between gap-3 border-t border-border py-2 text-sm"><span>{formatDate(run.date, true)}, {number.format(run.distanceMi)} mi</span><strong className="tabular-nums">{run.pace}</strong></li>)}
          </ul>
        ) : <Empty>{runLogs === undefined ? "Loading runs…" : `No ${hyroxOnly ? "tagged " : ""}runs of this type with a distance and time yet.`}</Empty>}
      </Card>
    </div>
  );
}
