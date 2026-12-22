import { useLiveQuery } from "dexie-react-hooks";
import { CalendarPlus, Check, ChevronRight, ExternalLink, Flame, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { ExerciseChart, PainChart, RomChart, SetsChart, StrengthChart } from "@/components/app/charts";
import { TargetRing } from "@/components/app/TargetRing";
import { Button, Card, Empty, Field, Modal, Segmented } from "@/components/app/ui";
import { SparkleIcon } from "@/components/ui/fitness-bento-grid";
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

export function RehabHome({ settings }: { settings: Settings }) {
  const today = useToday();
  const day = postOpDay(settings.surgeryDate, today);

  return (
    <div className="space-y-4">
      <section className="bento-card px-5 py-6 sm:px-7">
        <p className="text-sm text-muted-foreground">{formatDate(today, true)}</p>
        <h1 className="mt-1 text-[32px] font-bold leading-tight tracking-[-0.04em]">Today</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {day >= 0 ? `Day ${day} post-op` : `${-day} ${day === -1 ? "day" : "days"} until surgery`}
        </p>
        <Link to="/log" className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground focus-visible:ring-2">
          <Plus className="h-4 w-4" aria-hidden="true" /> Log a session
        </Link>
        <Link to="/checkin" className="mt-2 flex min-h-11 items-center justify-center rounded-full border border-border bg-secondary px-4 text-sm font-semibold focus-visible:ring-2">
          Shoulder check-in
        </Link>
      </section>

      <nav aria-label="Records" className="bento-card divide-y divide-border px-5 sm:px-7">
        <Link to="/history" className="flex min-h-12 items-center justify-between gap-3 text-sm font-semibold">
          History <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>
        <Link to="/progress" className="flex min-h-12 items-center justify-between gap-3 text-sm font-semibold">
          Shoulder progress <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        </Link>
      </nav>
    </div>
  );
}

export function Dashboard({ settings }: { settings: Settings }) {
  const today = useToday();
  const logs = useAllLogs();
  const phase = usePhaseStatus(today);
  const demo = useLiveQuery(() => hasDemoData(db), []);

  const day = postOpDay(settings.surgeryDate, today);
  const wd = weekAndDay(day);
  const months = day >= 0 ? monthsPostOp(settings.surgeryDate, today) : 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 px-1">
        <h1 className="text-[26px] font-bold tracking-[-0.03em]">Shoulder progress</h1>
        <Link to="/exercises" className="inline-flex min-h-11 items-center text-sm font-semibold text-lime underline underline-offset-4">
          Exercise library
        </Link>
      </div>
      {demo && (
        <div className="bento-card flex items-center justify-between gap-3 border border-primary/40 px-4 py-3 text-sm">
          <span>
            <strong>Example data.</strong> <span className="text-muted-foreground">Charts include sample logs.</span>
          </span>
          <Button className="min-h-9 shrink-0 text-xs" onClick={() => clearDemoData(db)}>
            Clear examples
          </Button>
        </div>
      )}

      {/* Hero: day count + phase, in the bento hero layout */}
      <section aria-label="Days post-op and phase" className="bento-card relative flex flex-col overflow-hidden md:flex-row">
        <div className="flex flex-1 flex-col justify-center px-6 py-7 md:py-9 md:pl-9">
          {day >= 0 ? (
            <>
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">Day</p>
              <p className="text-[64px] font-bold leading-none tracking-[-0.05em] tabular-nums">{day}</p>
              <p className="mt-1 text-lg font-semibold tracking-[-0.01em]">post-op</p>
              <p className="mt-3 text-sm text-muted-foreground">
                Week {wd!.week}, day {wd!.day}
                {months > 0 && ` · ${months} month${months === 1 ? "" : "s"}`}
              </p>
            </>
          ) : (
            <>
              <p className="text-[44px] font-bold leading-none tracking-[-0.04em] tabular-nums">{-day}</p>
              <p className="mt-1 text-lg font-semibold">days until surgery</p>
            </>
          )}
          <p className="mt-1 text-xs text-muted-foreground">
            {formatDate(settings.surgeryDate, true)} · {settings.side === "left" ? "Left" : "Right"} · {REPAIR_LABELS[settings.repairType]}
          </p>
        </div>
        <PhasePanel today={today} data={phase} />
      </section>

      {wd && <TypicalTimeline week={wd.week} />}

      {logs && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <WeekCard settings={settings} today={today} sessions={logs.sessions} />
            <MilestonesCard milestones={logs.milestones} surgeryDate={settings.surgeryDate} />
          </div>

          <Card title="Pain, last 30 days" label="Pain trend">
            <PainChart data={painTrend(logs.checkins, logs.sessions, logs.entries, today, 30)} />
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            <Card title="Sets per week" label="Weekly sets">
              {wd ? (
                <SetsChart data={weeklySets(logs.sessions, logs.entries, settings.surgeryDate, today, 12)} currentWeek={wd.week} />
              ) : (
                <Empty>Starts after surgery.</Empty>
              )}
            </Card>
            <StrengthCard settings={settings} logs={logs} />
          </div>

          <ExerciseProgressCard settings={settings} logs={logs} />
          <RomCard settings={settings} logs={logs} />
        </>
      )}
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
    <div
      className="relative m-3 mt-0 rounded-[16px] border border-border p-5 md:m-3 md:w-[300px] md:rounded-tl-[16px]"
      style={{ background: "linear-gradient(180deg, var(--inset) 0%, var(--card) 96%)" }}
    >
      {status.shown ? (
        <>
          <div className="flex items-center justify-between">
            <span className="pill">Phase {status.shown.number}</span>
            <span className="text-[11px] text-muted-foreground">{phaseWeekRange(phases, status.shown)}</span>
          </div>
          <p className="mt-3 text-[22px] font-bold leading-tight tracking-[-0.02em]">{status.shown.name}</p>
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
        className="mt-4 w-full text-xs"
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
                "flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left text-sm",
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
    </div>
  );
}

function TypicalTimeline({ week }: { week: number }) {
  const sources = useMemo(() => {
    const map = new Map<string, { label: string; url: string }>();
    for (const m of TYPICAL_MILESTONES) for (const s of m.sources) map.set(s.url, s);
    return [...map.values()];
  }, []);

  return (
    <Card title="Where others typically are" label="Typical timeline" action={<span className="pill">You: week {week}</span>}>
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
                    {state === "now" && <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-lime">Now</span>}
                  </p>
                  <span className="text-xs tabular-nums text-muted-foreground">{rangeLabel(m)}</span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{m.detail}</p>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="rounded-xl bg-secondary p-3 text-xs leading-relaxed text-muted-foreground">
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
    </Card>
  );
}

function WeekCard({ settings, today, sessions }: { settings: Settings; today: string; sessions: { id?: number; date: string }[] }) {
  const count = sessionsLast7Days(sessions, today);
  const streak = weekStreak(sessions, settings.surgeryDate, today, settings.weeklyTarget);
  return (
    <Card title="Last 7 days" label="Sessions against target">
      <div className="flex items-center gap-5">
        <TargetRing value={count} target={settings.weeklyTarget} />
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {count >= settings.weeklyTarget ? "Target hit." : `${settings.weeklyTarget - count} to go for your target.`}
          </p>
          <p className="flex items-center gap-1.5 text-sm">
            <Flame className="h-4 w-4 text-pink" />
            <strong className="tabular-nums">{streak}</strong> week{streak === 1 ? "" : "s"} in a row on target
          </p>
          <Link to="/log" className="inline-flex text-sm font-semibold text-lime underline-offset-2 hover:underline">
            Log a session →
          </Link>
        </div>
      </div>
    </Card>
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
              <label className="relative mt-1 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-secondary px-2.5 py-1 text-xs text-muted-foreground">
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
      action={latest && <span className="text-[22px] font-bold tabular-nums tracking-[-0.02em]">{latest.percent}%</span>}
    >
      {data.length ? (
        <>
          <StrengthChart data={data} />
          <p className="mt-1 text-xs text-muted-foreground">One-arm external rotation, repaired side as a % of the other. Bands use the approximate lb in Settings.</p>
        </>
      ) : (
        <Empty>
          Add a strength check from <Link to="/checkin" className="underline">Check-in</Link>.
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
      title="Progress"
      label="Per-exercise progress"
      action={
        used.length > 0 && (
          <select
            aria-label="Exercise"
            className="min-w-0 max-w-[65%] rounded-full border border-border bg-secondary px-3 py-1.5 text-sm"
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
      action={latest !== undefined && <span className="text-[22px] font-bold tabular-nums tracking-[-0.02em]">{latest}°</span>}
    >
      <Segmented label="Measure" value={field} onChange={setField} options={ROM_FIELDS.map((f) => ({ value: f.key, label: f.short }))} />
      <div className="mt-3">
        {data.length ? <RomChart data={data} field={field} goal={goal} /> : <Empty>Add range of motion in a daily check-in.</Empty>}
      </div>
      {goal === undefined && (
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <SparkleIcon className="h-3.5 w-3" color="var(--lime)" />
          Set goals with your PT in <Link to="/settings" className="underline">Settings</Link>.
        </p>
      )}
    </Card>
  );
}
