import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { Activity, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { useToday } from "@/hooks";
import { addDays, formatDate } from "@/lib/dates";
import { db } from "@/lib/db";
import { recentRunPaces, RUN_TYPES, summarizeTrainingWeek, type RunType } from "@/lib/hyrox";
import { trainingWeek } from "@/lib/training";
import "./training-journal.css";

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
    <main className="journal">
      <div className="journal-paper">
        <Link className="journal-secondary hyrox-back" to="/">← Training journal</Link>
        <header className="journal-heading">
          <p className="journal-kicker"><Activity size={17} aria-hidden="true" /> TRAINING PROGRESS</p>
          <h1>HYROX progress</h1>
          <p>Weekly strength and running, plus recent run pace.</p>
        </header>
        <label className="hyrox-filter journal-checkbox">
          <input type="checkbox" checked={hyroxOnly} onChange={(event) => setHyroxOnly(event.target.checked)} /> HYROX-tagged workouts only
        </label>

        <section className="journal-week hyrox-week" aria-labelledby="hyrox-week-heading">
          <div className="journal-week-heading">
            <div>
              <h2 id="hyrox-week-heading">{weekOffset === 0 ? "This week" : "Training week"}</h2>
              <p>{formatDate(start)} – {formatDate(end, true)}</p>
            </div>
            <div className="journal-week-controls">
              <button type="button" aria-label="Previous week" onClick={() => setWeekOffset((offset) => offset - 1)}><ChevronLeft size={19} /></button>
              <button type="button" aria-label="Next week" disabled={weekOffset === 0} onClick={() => setWeekOffset((offset) => Math.min(0, offset + 1))}><ChevronRight size={19} /></button>
            </div>
          </div>
          {weeklyLogs === undefined ? <p className="journal-status">Loading workouts…</p> : <>
            <p className="hyrox-total"><strong>{totals.total}</strong> {totals.total === 1 ? "session" : "sessions"} completed{!hyroxOnly && totals.tagged > 0 && ` · ${totals.tagged} HYROX-tagged`}</p>
            <div className="hyrox-split">
              <div className="hyrox-stat"><h3>Strength</h3><p><strong>{totals.strength}</strong> {totals.strength === 1 ? "session" : "sessions"}</p></div>
              <div className="hyrox-stat"><h3>Running</h3><p><strong>{totals.run}</strong> {totals.run === 1 ? "run" : "runs"} · <strong>{number.format(totals.distanceMi)}</strong> mi</p></div>
            </div>
            {totals.other > 0 && <p className="journal-status hyrox-other">{totals.other} other {totals.other === 1 ? "session" : "sessions"} (includes station practice)</p>}
          </>}
        </section>

        <section className="journal-note" aria-labelledby="hyrox-pace-heading">
          <h2 id="hyrox-pace-heading">Recent pace</h2>
          <p className="journal-status">Compare the latest runs of the same type, across weeks.</p>
          <label className="hyrox-run-picker">Run type <select value={runType} onChange={(event) => setRunType(event.target.value as RunType)}>
            {RUN_TYPES.map((type) => <option key={type.id} value={type.id}>{type.label}</option>)}
          </select></label>
          {paces.length > 0 ? <ul className="hyrox-pace-list">
            {paces.map((run) => <li key={run.id}><span>{formatDate(run.date, true)} <small>· {number.format(run.distanceMi)} mi</small></span><strong>{run.pace}</strong></li>)}
          </ul> : <p className="journal-status hyrox-no-pace">{runLogs === undefined ? "Loading runs…" : `No ${hyroxOnly ? "tagged " : ""}runs of this type with a distance and duration yet.`}</p>}
        </section>
      </div>
    </main>
  );
}
