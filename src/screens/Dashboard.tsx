import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, Check, ExternalLink, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ExerciseChart, PainChart, RomChart, SetsChart, StrengthChart } from "@/components/app/charts";
import { Button, Card, Empty, Field, Modal, PageHeader, Segmented } from "@/components/app/ui";
import { useAllLogs, usePhaseStatus, useToday } from "@/hooks";
import { db } from "@/lib/db";
import { formatDate, monthsPostOp, postOpDay, weekAndDay } from "@/lib/dates";
import { clearDemoData, hasDemoData } from "@/lib/demo";
import { phaseWeekRange, sortPhases } from "@/lib/phases";
import {
  exerciseProgress,
  painTrend,
  romSeries,
  sessionsLast7Days,
  strengthSeries,
  weeklySets,
  weekStreak,
} from "@/lib/stats";
import { rangeLabel, timelineState, TYPICAL_MILESTONES } from "@/lib/typical-timeline";
import { REPAIR_LABELS, ROM_FIELDS, type Milestone, type Rom, type Settings } from "@/lib/types";
import { cn } from "@/lib/utils";
import { LiftCard, RaceCard } from "./RaceCard";

export function Dashboard({ settings }: { settings: Settings | null }) {
  return (
    <div className="space-y-5">
      <PageHeader title="Progress" />
      <RaceCard />
      <LiftCard />
      {settings && <ShoulderProgress settings={settings} />}
    </div>
  );
}

function ShoulderProgress({ settings }: { settings: Settings }) {
  const today = useToday();
  const logs = useAllLogs();
  const phase = usePhaseStatus(today);
  const demo = useLiveQuery(() => hasDemoData(db), []);

  const day = postOpDay(settings.surgeryDate, today);
  const wd = weekAndDay(day);
  const months = day >= 0 ? monthsPostOp(settings.surgeryDate, today) : 0;

  return (
    <div className="space-y-5">
      <Card
        title="Shoulder"
        action={
          <Link to="/summary" className="shrink-0 py-2 text-sm font-semibold underline underline-offset-4">
            PT summary
          </Link>
        }
      >
        <p className="text-sm text-muted-foreground">
          {
          day >= 0
            ? `Day ${day}, week ${wd!.week}${months > 0 ? `, ${months} month${months === 1 ? "" : "s"}` : ""}. ${REPAIR_LABELS[settings.repairType]} repair, ${settings.side} side`
            : `${-day} days until surgery`}
        </p>
      </Card>
      {demo && (
        <div className="flex items-center justify-between gap-3 border border-border px-3 py-2 text-sm">
          <span>Includes example logs.</span>
          <Button className="shrink-0" onClick={() => clearDemoData(db)}>
            Clear examples
          </Button>
        </div>
      )}

      {logs && (
        <>
          <ExerciseProgressCard settings={settings} logs={logs} />
          <Card title="Pain, last 30 days" label="Pain trend">
            <PainChart data={painTrend(logs.checkins, logs.sessions, logs.entries, today, 30)} />
          </Card>
          <div className="grid gap-5 md:grid-cols-2 md:gap-6">
            <RomCard settings={settings} logs={logs} />
            <StrengthCard settings={settings} logs={logs} />
          </div>
          <div className="grid gap-5 md:grid-cols-2 md:gap-6">
            <Card title="Sets per week" label="Weekly sets">
              {wd ? (
                <>
                  <SetsChart data={weeklySets(logs.sessions, logs.entries, settings.surgeryDate, today, 12)} currentWeek={wd.week} />
                  <WeekLine settings={settings} today={today} sessions={logs.sessions} />
                </>
              ) : (
                <Empty>Starts after surgery.</Empty>
              )}
            </Card>
            <MilestonesCard milestones={logs.milestones} surgeryDate={settings.surgeryDate} />
          </div>
        </>
      )}
      <PhasePanel today={today} data={phase} />
      {wd && <TypicalTimeline week={wd.week} />}
    </div>
  );
}

type PhaseData = ReturnType<typeof usePhaseStatus>;

function PhasePanel({ today, data }: { today: string; data: PhaseData }) {
  const [open, setOpen] = useState(false);
  const [phaseNumber, setPhaseNumber] = useState<number | null>(null);
  const [date, setDate] = useState(today);
  if (!data) return null;
  const { status, phases } = data;
  const sorted = sortPhases(phases);

  async function saveClearance() {
    if (phaseNumber === null) return;
    await db.clearances.add({ phaseNumber, date });
    setOpen(false);
  }

  return (
    <section aria-label="Phase" className="bento-card py-4">
      {status.shown ? (
        <>
          <div className="flex items-center justify-between">
            <span className="pill">Phase {status.shown.number}</span>
            <span className="text-[11px] text-muted-foreground">{phaseWeekRange(phases, status.shown)}</span>
          </div>
          <p className="mt-3 text-lg font-semibold leading-tight">{status.shown.name}</p>
          {status.source === "pt" ? (
            <p className="mt-2 text-xs text-muted-foreground">
              <span className="font-semibold text-lime">PT cleared</span> on {formatDate(status.clearance!.date, true)}
              {status.estimated && status.estimated.number !== status.shown.number && (
                <> · typical for this week: phase {status.estimated.number}</>
              )}
            </p>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Typical phase, confirm with your PT</p>
          )}
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Phases start on surgery day.</p>
      )}
      <Button
        className="mt-4 w-full"
        onClick={() => {
          setPhaseNumber(status.shown?.number ?? sorted[0]?.number ?? 1);
          setDate(today);
          setOpen(true);
        }}
      >
        <Check className="h-4 w-4" /> PT cleared me for a phase
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="PT cleared me for…">
        <div className="space-y-2">
          {sorted.map((p) => (
            <button
              key={p.number}
              type="button"
              onClick={() => setPhaseNumber(p.number)}
              className={cn(
                "flex w-full items-center justify-between border px-4 py-3 text-left text-sm",
                phaseNumber === p.number ? "border-primary bg-accent text-accent-foreground" : "border-border bg-secondary",
              )}
            >
              <span>
                <strong>Phase {p.number}</strong> · {p.name}
              </span>
              <span className="text-xs text-muted-foreground">{phaseWeekRange(phases, p)}</span>
            </button>
          ))}
        </div>
        <div className="mt-4">
          <Field label="Date cleared">
            <input type="date" className="field" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Button variant="primary" className="mt-5 w-full" onClick={saveClearance} disabled={!date}>
          Save clearance
        </Button>
        <p className="mt-3 text-xs text-muted-foreground">This replaces the typical estimate. Remove clearances in Settings.</p>
      </Modal>
    </section>
  );
}

function TypicalTimeline({ week }: { week: number }) {
  const sources = useMemo(() => {
    const map = new Map<string, { label: string; url: string }>();
    for (const m of TYPICAL_MILESTONES) for (const s of m.sources) map.set(s.url, s);
    return [...map.values()];
  }, []);

  return (
    <details className="bento-card py-4">
      <summary className="cursor-pointer py-2 text-base font-semibold">Where others typically are at week {week}</summary>
      <div className="mt-4">
      <ol className="relative space-y-0">
        {TYPICAL_MILESTONES.map((m, i) => {
          const state = timelineState(m, week);
          const last = i === TYPICAL_MILESTONES.length - 1;
          return (
            <li key={m.id} className="relative flex gap-3 pb-4">
              {!last && <span aria-hidden className="absolute top-5 left-[9px] h-full w-px bg-border" />}
              <span
                aria-hidden
                className={cn(
                  "relative z-10 mt-0.5 flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full border-2",
                  state === "past" && "border-lime bg-lime",
                  state === "now" && "border-lime bg-card",
                  state === "ahead" && "border-border bg-card",
                )}
              >
                {state === "past" && <Check className="h-3 w-3 text-primary-foreground" strokeWidth={3} />}
                {state === "now" && <span className="h-2 w-2 rounded-full bg-lime" />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className={cn("text-sm font-semibold", state === "ahead" && "text-muted-foreground")}>
                    {m.label}
                    {state === "now" && <span className="ml-2 text-xs font-semibold text-lime">Now</span>}
                  </p>
                  <span className="text-xs tabular-nums text-muted-foreground">{rangeLabel(m)}</span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{m.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="text-xs leading-relaxed text-muted-foreground">
        From published hospital guidelines, for comparison only. Your surgeon's and PT's plan comes first. Sources:{" "}
        {sources.map((s, i) => (
          <span key={s.url}>
            {i > 0 && ", "}
            <a href={s.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 underline underline-offset-2 hover:text-foreground">
              {s.label}
              <ExternalLink className="h-3 w-3" />
            </a>
          </span>
        ))}
      </div>
      </div>
    </details>
  );
}

function WeekLine({ settings, today, sessions }: { settings: Settings; today: string; sessions: { id?: number; date: string }[] }) {
  const streak = weekStreak(sessions, settings.surgeryDate, today, settings.weeklyTarget);
  return (
    <p className="mt-2 text-sm text-muted-foreground">
      {sessionsLast7Days(sessions, today)} of {settings.weeklyTarget} sessions in the last 7 days. {streak} week{streak === 1 ? "" : "s"} in a row on target.
    </p>
  );
}

function MilestonesCard({ milestones, surgeryDate }: { milestones: Milestone[]; surgeryDate?: string }) {
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState("PT appointment");
  const [date, setDate] = useState("");
  const sorted = [...milestones].sort((a, b) => (a.date ?? "9999").localeCompare(b.date ?? "9999"));

  async function add() {
    if (!label.trim()) return;
    await db.milestones.add({
      kind: label === "PT appointment" ? "pt_appointment" : "custom",
      label: label.trim(),
      date: date || undefined,
      done: false,
    });
    setAdding(false);
    setDate("");
  }

  return (
    <Card
      title="Milestones"
      label="Milestones"
      action={
        <Button className="min-h-9 px-3 text-xs" onClick={() => setAdding(true)} aria-label="Add milestone">
          <CalendarPlus className="h-4 w-4" /> Add
        </Button>
      }
    >
      <ul className="divide-y divide-border">
        {sorted.map((m) => (
          <li key={m.id} className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
            <button
              type="button"
              aria-label={m.done ? `Mark ${m.label} not done` : `Mark ${m.label} done`}
              onClick={() => db.milestones.update(m.id!, { done: !m.done })}
              className={cn(
                "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2",
                m.done ? "border-lime bg-lime" : "border-border",
              )}
            >
              {m.done && <Check className="h-3.5 w-3.5 text-primary-foreground" strokeWidth={3} />}
            </button>
            <div className="min-w-0 flex-1">
              <p className={cn("text-sm font-medium leading-snug break-words", m.done && "text-muted-foreground line-through")}>{m.label}</p>
              {/* The visible text sits under a transparent date input, so tapping it opens the native picker. */}
              <label className="relative mt-1 inline-flex cursor-pointer items-center gap-1.5 py-1 underline decoration-border underline-offset-4 text-xs text-muted-foreground">
                <CalendarPlus className="h-3.5 w-3.5" />
                {m.date ? (
                  <span className="tabular-nums text-foreground">
                    {formatDate(m.date, true)}
                    {surgeryDate && postOpDay(surgeryDate, m.date) >= 0 && (
                      <span className="text-muted-foreground"> · day {postOpDay(surgeryDate, m.date)}</span>
                    )}
                  </span>
                ) : (
                  "Add date"
                )}
                <input
                  type="date"
                  aria-label={`${m.label} date`}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  value={m.date ?? ""}
                  onClick={(e) => e.currentTarget.showPicker?.()}
                  onChange={(e) => db.milestones.update(m.id!, { date: e.target.value || undefined })}
                />
              </label>
            </div>
            <button type="button" aria-label={`Delete ${m.label}`} className="-mr-1 p-1.5 text-muted-foreground hover:text-destructive" onClick={() => db.milestones.delete(m.id!)}>
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {sorted.length === 0 && <Empty>No milestones yet.</Empty>}
      <Modal open={adding} onClose={() => setAdding(false)} title="Add milestone">
        <div className="space-y-4">
          <Field label="What">
            <input className="field" value={label} onChange={(e) => setLabel(e.target.value)} list="milestone-suggestions" />
            <datalist id="milestone-suggestions">
              <option value="PT appointment" />
              <option value="Surgeon follow-up" />
              <option value="Sling off" />
              <option value="First full push-up" />
              <option value="Return to lifting" />
              <option value="Return to BJJ" />
            </datalist>
          </Field>
          <Field label="Date">
            <input type="date" className="field" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Button variant="primary" className="w-full" onClick={add}>
            <Plus className="h-4 w-4" /> Add milestone
          </Button>
        </div>
      </Modal>
    </Card>
  );
}

type Logs = NonNullable<ReturnType<typeof useAllLogs>>;

function StrengthCard({ settings, logs }: { settings: Settings; logs: Logs }) {
  const data = strengthSeries(logs.strength, settings.bands);
  const latest = data.at(-1);
  return (
    <Card
      title="Repaired side strength"
      label="Strength compared with other side"
      action={latest && <span className="font-display text-[28px] tabular-nums">{latest.percent}%</span>}
    >
      {data.length ? (
        <>
          <StrengthChart data={data} />
          <p className="mt-1 text-xs text-muted-foreground">One-arm external rotation, repaired side as a % of the other. Bands use the approximate lb in Settings.</p>
        </>
      ) : (
        <Empty>
          Add a strength check from <Link to="/checkin" className="underline">a check-in</Link>.
        </Empty>
      )}
    </Card>
  );
}

function ExerciseProgressCard({ settings, logs }: { settings: Settings; logs: Logs }) {
  const used = useMemo(() => {
    const ids = new Set(logs.entries.map((e) => e.exerciseId));
    return logs.exercises.filter((e) => ids.has(e.id!)).sort((a, b) => a.name.localeCompare(b.name));
  }, [logs.entries, logs.exercises]);
  const [selected, setSelected] = useState<number | null>(null);
  const exercise = used.find((e) => e.id === selected) ?? used[0];

  return (
    <Card
      title="PT exercises"
      label="Per-exercise progress"
      action={
        used.length > 0 && (
          <select
            aria-label="Exercise"
            className="min-w-0 max-w-[65%] border-b border-foreground/60 bg-transparent py-2 text-sm"
            value={exercise?.id}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {used.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
        )
      }
    >
      {exercise ? (
        <ExerciseChart
          data={exerciseProgress(exercise, logs.sessions, logs.entries, settings.bands)}
          repsLabel={exercise.measure === "seconds" ? "Seconds" : "Reps"}
        />
      ) : (
        <Empty>Log a session to see progress here.</Empty>
      )}
    </Card>
  );
}

function RomCard({ settings, logs }: { settings: Settings; logs: Logs }) {
  const [field, setField] = useState<keyof Rom>("flexion");
  const data = romSeries(logs.checkins);
  const goal = settings.romGoals[field];
  const latest = [...data].reverse().find((d) => typeof d[field] === "number")?.[field];
  return (
    <Card
      title="Range of motion"
      label="Range of motion"
      action={latest !== undefined && <span className="font-display text-[28px] tabular-nums">{latest}°</span>}
    >
      <Segmented label="Measure" value={field} onChange={setField} options={ROM_FIELDS.map((f) => ({ value: f.key, label: f.short }))} />
      <div className="mt-3">
        {data.length ? <RomChart data={data} field={field} goal={goal} /> : <Empty>Add range of motion in a daily check-in.</Empty>}
      </div>
      {goal === undefined && (
        <p className="mt-1 text-xs text-muted-foreground">
          Set goals with your PT in <Link to="/settings" className="underline">Settings</Link>.
        </p>
      )}
    </Card>
  );
}
