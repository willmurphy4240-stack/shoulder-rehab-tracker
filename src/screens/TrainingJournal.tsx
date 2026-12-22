import { useLiveQuery } from "dexie-react-hooks";
import { ArrowUpRight, BookOpen, Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useToday } from "@/hooks";
import { addDays, formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatPace, formatRunTime, getTrainingType as getType, trainingWeek, type TrainingKind, type TrainingLog } from "@/lib/training";
import { WorkoutForm } from "./WorkoutForm";
import "./training-journal.css";

const rows: { label: string; kind: TrainingKind }[] = [
  { label: "Lift", kind: "strength" },
  { label: "Run", kind: "run" },
  { label: "Other", kind: "other" },
];

export function TrainingJournal() {
  const today = useToday();
  const [picked, setPicked] = useState<string>();
  const date = picked ?? today;
  const week = trainingWeek(date);
  const start = week[0].date;
  const end = week[6].date;
  const selected = week.find((day) => day.date === date)!;
  const entries = useLiveQuery(() => db.trainingLogs.where("date").between(start, end, true, true).toArray(), [start, end], []);
  const [form, setForm] = useState<{ date: string; entry?: TrainingLog }>();
  const [saved, setSaved] = useState<{ date: string; message: string }>();
  const visibleRows = rows.filter((row) => row.kind !== "other" || entries.some((entry) => entry.type === "other"));
  const matching = entries.filter((entry) => entry.date === date);
  const planDone = selected.plan && matching.some((entry) => entry.type === selected.plan?.id);

  function pick(day: string) {
    setPicked(day);
    setForm(undefined);
    setSaved(undefined);
  }

  return (
    <main className="journal">
      <div className="journal-paper">
        <header className="journal-heading">
          <p className="journal-kicker"><BookOpen size={17} aria-hidden="true" /> TRAINING LOG</p>
          <h1>Training journal</h1>
          <p>Strength &amp; running for HYROX</p>
        </header>

        <section className="journal-week" aria-labelledby="journal-week-label">
          <div className="journal-week-heading">
            <div>
              <h2 id="journal-week-label">{start === trainingWeek(today)[0].date ? "This week" : "Weekly split"}</h2>
              <p>{formatDate(start)} – {formatDate(end, true)}</p>
            </div>
            <div className="journal-week-controls">
              <button type="button" aria-label="Previous week" onClick={() => pick(addDays(date, -7))}><ChevronLeft size={19} /></button>
              <button type="button" aria-label="Next week" onClick={() => pick(addDays(date, 7))}><ChevronRight size={19} /></button>
            </div>
          </div>
          <div className="journal-grid" style={{ "--tracker-rows": visibleRows.length } as React.CSSProperties}>
            <div className="journal-grid-labels" aria-hidden="true">
              <span />
              {visibleRows.map((row) => <span key={row.kind}>{row.label}</span>)}
            </div>
            {week.map((day) => {
              const logged = entries.filter((entry) => entry.date === day.date);
              const complete = logged.some((entry) => entry.type === day.plan?.id);
              return (
                <button key={day.date} type="button" className="journal-day" aria-pressed={date === day.date}
                  aria-current={day.date === today ? "date" : undefined}
                  aria-label={`${day.weekday}, ${formatDate(day.date)}, ${day.plan?.label ?? "rest"}${day.plan ? complete ? " completed" : " planned" : ""}${logged.length ? `, ${logged.length} logged` : ""}`}
                  onClick={() => pick(day.date)}>
                  <span className="journal-day-label">{day.weekday.slice(0, 3)}<strong>{Number(day.date.slice(-2))}</strong></span>
                  {visibleRows.map(({ kind }) => (
                    <span key={kind} className={`journal-cell ink-${kind}`} aria-hidden="true">
                      {day.plan?.kind === kind && !complete && <i className="journal-mark" />}
                      {logged.some((entry) => getType(entry.type).kind === kind) && <i className="journal-mark is-done" />}
                    </span>
                  ))}
                </button>
              );
            })}
          </div>
          <p className="journal-legend"><span><i className="journal-mark" /> Planned</span><span><i className="journal-mark is-done" /> Logged</span></p>
        </section>

        <section className="journal-note" aria-labelledby="journal-day-title">
          <p className="journal-kicker">{selected.weekday}, {formatDate(date)}</p>
          <h2 id="journal-day-title">{selected.plan?.label ?? "Rest day"}</h2>
          <p className="journal-status">{planDone ? "Planned workout logged" : selected.plan ? "Planned workout" : "No workout planned"}</p>
          {matching.length > 0 && <ul className="journal-entries" aria-label="Logged workouts">
            {matching.map((entry) => <li key={entry.id}>
              <Check size={16} aria-hidden="true" />
              <div className="journal-entry-detail"><LoggedWorkout entry={entry} /></div>
              <button className="journal-secondary journal-edit" type="button" aria-label={`Edit ${getType(entry.type).label}`} onClick={() => { setSaved(undefined); setForm({ date, entry }); }}>Edit</button>
            </li>)}
          </ul>}
          {form?.date === date ? (
            <WorkoutForm key={`${date}-${form.entry?.id ?? "new"}`} date={date} planned={selected.plan?.id} entry={form.entry}
              onCancel={() => setForm(undefined)} onSave={() => {
                setForm((open) => open === form ? undefined : open);
                setSaved({ date, message: form.entry ? "Workout updated." : "Workout logged." });
              }} />
          ) : (
            <button className="journal-primary" type="button" onClick={() => { setSaved(undefined); setForm({ date }); }}><Plus size={18} /> Log a workout</button>
          )}
          <p role="status" className="journal-message">{saved?.date === date ? saved.message : ""}</p>
        </section>

        <Link className="journal-shoulder" to="/hyrox">
          <span><strong>HYROX progress</strong><small>Weekly training &amp; recent run pace</small></span>
          <ArrowUpRight size={19} aria-hidden="true" />
        </Link>
        <Link className="journal-shoulder" to="/shoulder">
          <span><strong>Shoulder</strong><small>Check-ins, rehab logs &amp; progress</small></span>
          <ArrowUpRight size={19} aria-hidden="true" />
        </Link>
        <Link className="journal-backup" to="/backup">Backups</Link>
      </div>
    </main>
  );
}

function LoggedWorkout({ entry }: { entry: TrainingLog }) {
  const pace = formatPace(entry.distanceMi, entry.durationSeconds);
  return <>
    <strong>{getType(entry.type).label}</strong>
    {entry.hyrox === true && <span className="journal-hyrox-tag">HYROX</span>}
    {entry.exercises?.map((exercise, index) => <p key={index}>{exercise.name}{exercise.sets !== undefined && ` · ${exercise.sets} sets`}{exercise.reps !== undefined && ` · ${exercise.reps} reps`}{exercise.weightLb !== undefined && ` · ${exercise.weightLb} lb`}</p>)}
    {pace && entry.durationSeconds !== undefined && <p>{entry.distanceMi} mi · {formatRunTime(entry.durationSeconds)} · {pace}</p>}
    {entry.intervals && <p>Intervals: {entry.intervals}</p>}
    {entry.note && <p>{entry.note}</p>}
  </>;
}
