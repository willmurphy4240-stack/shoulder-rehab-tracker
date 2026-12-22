import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Keypad } from "@/components/app/Keypad";
import { Button, Field, Modal, Scale } from "@/components/app/ui";
import { usePhaseStatus, useToday } from "@/hooks";
import { addDays, formatDate, isValidISODate, parseISODate, postOpDay, weekAndDay } from "@/lib/dates";
import { db, deleteSession, previousWork, saveSession } from "@/lib/db";
import {
  amountKey,
  columnCount,
  fillFromLast,
  isDone,
  nextCell,
  recordedSets,
  rowFromEntry,
  setValue,
  suggestion,
  toEntries,
  type Cell,
  type PlannerRow,
} from "@/lib/planner";
import { entrySets, loadLabel, sessionsLast7Days, setsLabel, summarizeSets } from "@/lib/stats";
import { CATEGORY_LABELS, type Band, type Category, type Entry, type Exercise, type Load, type Measure, type Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Remembers which exercises are on a page, so ones not filled in yet survive a reload. */
const planStore = {
  get(date: string): number[] | null {
    try {
      const v = JSON.parse(localStorage.getItem(`plan:${date}`) ?? "null");
      return Array.isArray(v) ? v : null;
    } catch {
      return null;
    }
  },
  set(date: string, ids: number[]) {
    try {
      localStorage.setItem(`plan:${date}`, JSON.stringify(ids));
    } catch {
      /* only a convenience */
    }
  },
};

/** The page being edited. Saves hold on to this object, so a late one can't land on another day. */
interface Page {
  date: string;
  id?: number;
  keepsPlan: boolean;
}

export function DayPage({ settings }: { settings: Settings }) {
  const today = useToday();
  const [params, setParams] = useSearchParams();
  const asked = params.get("date");
  const date = asked && isValidISODate(asked) && asked <= today ? asked : today;
  const which = params.get("s");
  const phase = usePhaseStatus(today);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);

  const page = useRef<Page | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [rows, setRows] = useState<PlannerRow[] | null>(null);
  const [lastById, setLastById] = useState<Map<number, Entry>>(new Map());
  const [note, setNote] = useState("");
  const [cell, setCell] = useState<Cell | null>(null);
  /** Digits typed in the open box; null until something is typed */
  const [typed, setTyped] = useState<string | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  const [picking, setPicking] = useState(false);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    // The address gains the session's id after its first save; that's already the open page.
    if (which && which !== "new" && page.current?.id === Number(which) && page.current.date === date) return;
    let cancelled = false;
    page.current = null;
    setRows(null);
    setCell(null);
    setDetails(null);
    (async () => {
      await queue.current;
      const onDate = await db.sessions.where("date").equals(date).sortBy("id");
      const session = which === "new" ? undefined : (onDate.find((s) => s.id === Number(which)) ?? onDate[0]);
      const work = await previousWork(db, date, session?.id);
      const entries = session ? await db.entries.where("sessionId").equals(session.id!).sortBy("id") : [];
      if (cancelled) return;
      const keepsPlan = which !== "new" && (!session || session.id === onDate[0]?.id);
      const plan = (keepsPlan ? planStore.get(date) : null) ?? (session ? [] : work.plan);
      const left = [...entries];
      const next: PlannerRow[] = [];
      for (const id of plan) {
        const i = left.findIndex((e) => e.exerciseId === id);
        if (i >= 0) next.push(rowFromEntry(left.splice(i, 1)[0], work.last.get(id)));
        else {
          const last = work.last.get(id);
          next.push({ exerciseId: id, sets: [], last: last ? entrySets(last) : [] });
        }
      }
      next.push(...left.map((e) => rowFromEntry(e, work.last.get(e.exerciseId))));
      page.current = { date, id: session?.id, keepsPlan };
      setLastById(work.last);
      setNote(session?.note ?? "");
      setRows(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [date, which]);

  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id!, e])), [exercises]);
  const measureOf = useCallback((id: number): Measure => byId.get(id)?.measure ?? "reps", [byId]);

  /** Every change is saved straight away, one write after another. */
  function commit(next: PlannerRow[], nextNote = note) {
    const p = page.current;
    if (!p) return;
    setRows(next);
    setNote(nextNote);
    if (p.keepsPlan) planStore.set(p.date, next.map((r) => r.exerciseId));
    const entries = toEntries(next, settings.bands);
    queue.current = queue.current.then(async () => {
      try {
        if (entries.length) {
          const isNew = p.id === undefined;
          p.id = await saveSession(db, { id: p.id, date: p.date, note: nextNote.trim() || undefined }, entries);
          if (isNew && which === "new" && page.current === p) setParams({ date: p.date, s: String(p.id) }, { replace: true });
        } else if (p.id !== undefined) {
          const id = p.id;
          await deleteSession(db, id);
          p.id = undefined;
        }
        setSaveError(false);
      } catch {
        setSaveError(true);
      }
    });
  }

  const patchRow = (i: number, fn: (r: PlannerRow) => PlannerRow) => rows && commit(rows.map((r, j) => (j === i ? fn(r) : r)));

  function open(next: Cell | null) {
    setCell(next);
    setTyped(null);
    if (next)
      requestAnimationFrame(() =>
        document.getElementById(`set-${next.row}-${next.set}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
      );
  }

  if (!rows || !exercises || !sessions) return null;

  const go = (d: string) => setParams(d === today ? {} : { date: d });
  const onDate = sessions.filter((s) => s.date === date).sort((a, b) => a.id! - b.id!);
  const day = postOpDay(settings.surgeryDate, date);
  const wd = weekAndDay(day);
  const shown = phase?.status.shown;
  const written = rows.some((r) => recordedSets(r).length > 0);

  // The open box
  const activeRow = cell ? rows[cell.row] : undefined;
  const activeMeasure = activeRow ? measureOf(activeRow.exerciseId) : "reps";
  const activeKey = amountKey(activeMeasure);
  const activeSet = cell && activeRow ? activeRow.sets[cell.set] : undefined;
  const hint = cell && activeRow ? suggestion(activeRow, cell.set, activeMeasure) : {};

  function writeNumber(text: string) {
    if (!cell) return;
    setTyped(text);
    const n = text === "" || text === "." ? undefined : Number(text);
    patchRow(cell.row, (r) =>
      setValue(r, cell.set, cell.field === "load" ? { load: n === undefined ? undefined : { kind: "lb", value: n } } : { [activeKey]: n }),
    );
  }

  function currentNumber(withHint: boolean): number | undefined {
    if (cell?.field === "load") {
      const load = activeSet?.load ?? (withHint ? hint.load : undefined);
      return load?.kind === "lb" ? load.value : undefined;
    }
    return activeSet?.[activeKey] ?? (withHint ? hint[activeKey] : undefined);
  }

  function onDigit(d: string) {
    const isWeight = cell?.field === "load";
    if (d === "." && (!isWeight || typed?.includes("."))) return;
    const text = `${typed ?? ""}${d}`;
    if (text.replace(".", "").length > (isWeight ? 4 : 3)) return;
    writeNumber(text.replace(/^0+(?=\d)/, ""));
  }

  function onNext() {
    if (!cell || !rows) return;
    let next = rows;
    const value = cell.field === "load" ? activeSet?.load : activeSet?.[activeKey];
    const grey = cell.field === "load" ? hint.load : hint[activeKey];
    // An untouched box takes the grey value. One that was just cleared stays blank.
    if (value === undefined && grey !== undefined && typed === null) {
      next = rows.map((r, i) => (i === cell.row ? setValue(r, cell.set, cell.field === "load" ? { load: hint.load } : { [activeKey]: hint[activeKey] }) : r));
      commit(next);
    }
    open(nextCell(next, cell, measureOf));
  }

  function tick(i: number) {
    if (!rows) return;
    const row = rows[i];
    if (isDone(row)) {
      // Only undo a tick that added nothing new, so real numbers are never wiped by a stray tap.
      if (row.last.length && JSON.stringify(fillFromLast({ ...row, sets: [] }).sets) === JSON.stringify(row.sets)) patchRow(i, (r) => ({ ...r, sets: [] }));
      else setDetails(i);
    } else if (row.last.length) {
      patchRow(i, fillFromLast);
      setCell(null);
    } else open({ row: i, set: 0, field: measureOf(row.exerciseId) === "load" ? "load" : "amount" });
  }

  function addExercise(ex: Exercise) {
    if (!rows) return;
    const last = lastById.get(ex.id!);
    commit([...rows, { exerciseId: ex.id!, sets: [], last: last ? entrySets(last) : [] }]);
    setPicking(false);
    open({ row: rows.length, set: 0, field: ex.measure === "load" ? "load" : "amount" });
  }

  const upcoming = cell ? nextCell(rows, cell, measureOf) : null;

  return (
    <div className={cn(cell && "pb-[340px]")}>
      <DateHeader date={date} today={today} marked={new Set(sessions.map((s) => s.date))} onGo={go} />

      <div className="grid border-t-[1.5px] border-foreground md:grid-cols-2 md:gap-6 md:border-t-0">
        <section aria-label="Recovery" className="border-b border-border py-3 md:border-t-[1.5px] md:border-t-foreground">
          <p className="label">Recovery</p>
          <p className="text-[15px] font-medium">{wd ? `Day ${day}, week ${wd.week}` : `${-day} days until surgery`}</p>
          {date === today && shown && (
            <p className="text-sm text-muted-foreground">
              Phase {shown.number}, {shown.name}. {phase?.status.source === "pt" ? "PT cleared" : "Typical, confirm with your PT"}
            </p>
          )}
          <p className="text-sm text-muted-foreground">
            {sessionsLast7Days(sessions, date)} of {settings.weeklyTarget} sessions in {date === today ? "the last" : "those"} 7 days
          </p>
        </section>
        <PainToday date={date} />
      </div>

      <section aria-label="Exercises" className="mt-6">
        <div className="flex items-end justify-between border-b-[1.5px] border-foreground pb-1.5">
          <h2 className="label mb-0">Exercises</h2>
          {(onDate.length > 1 || which === "new") && (
            <div className="flex gap-3 text-sm" role="group" aria-label="Session">
              {onDate.map((s, i) => {
                const current = which ? Number(which) === s.id : i === 0;
                return (
                  <button key={s.id} type="button" aria-pressed={current} className={cn("min-h-8", current && "font-semibold underline underline-offset-4")} onClick={() => setParams({ date, s: String(s.id) })}>
                    Session {i + 1}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {rows.length === 0 && <p className="py-6 text-sm text-muted-foreground">Nothing here yet. Add your first exercise. Next time it'll be waiting with these numbers filled in.</p>}

        {rows.map((row, i) => (
          <ExerciseRow
            key={i}
            index={i}
            row={row}
            exercise={byId.get(row.exerciseId)}
            bands={settings.bands}
            cell={cell?.row === i ? cell : null}
            typed={typed}
            early={shown?.number}
            onTick={() => tick(i)}
            onDetails={() => {
              setCell(null);
              setDetails(i);
            }}
            onCell={(set, field) => open({ row: i, set, field })}
          />
        ))}
      </section>

      <button type="button" className="flex min-h-12 w-full items-center gap-2 border-b border-border text-left text-[15px] font-medium" onClick={() => { setCell(null); setPicking(true); }}>
        <Plus className="h-4 w-4" /> Add exercise
      </button>

      {written && (
        <label className="mt-5 block">
          <span className="label">Notes</span>
          <textarea className="ruled w-full resize-none bg-transparent" rows={3} value={note} onChange={(e) => commit(rows, e.target.value)} />
        </label>
      )}

      <div className="mt-3 flex min-h-11 flex-wrap items-center justify-between gap-x-5 text-sm text-muted-foreground">
        <span role="status">{saveError ? <strong className="text-destructive">Couldn't save. Check this device's storage.</strong> : written ? "Saved as you go" : ""}</span>
        {written && (
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setParams({ date, s: "new" })}>
            Start another session
          </button>
        )}
      </div>

      {cell && activeRow && (
        <Keypad
          title={`Set ${cell.set + 1} ${cell.field === "load" ? "weight" : activeKey}`}
          hint={byId.get(activeRow.exerciseId)?.name ?? ""}
          weight={cell.field === "load"}
          load={activeSet?.load}
          bands={settings.bands}
          nextLabel={upcoming ? "Next" : "Done"}
          onDigit={onDigit}
          onBackspace={() => writeNumber((typed ?? String(currentNumber(false) ?? "")).slice(0, -1))}
          onStep={(by) => writeNumber(String(Math.max(0, (currentNumber(true) ?? 0) + by)))}
          onLoad={(load) => {
            const next = rows.map((r, i) => (i === cell.row ? setValue(r, cell.set, { load }) : r));
            commit(next);
            open(nextCell(next, cell, measureOf));
          }}
          onNext={onNext}
          onClose={() => open(null)}
        />
      )}

      <Modal open={details !== null && rows[details] !== undefined} onClose={() => setDetails(null)} title={details !== null ? (byId.get(rows[details]?.exerciseId)?.name ?? "Exercise") : ""}>
        {details !== null && rows[details] && (
          <div className="space-y-5">
            <div>
              <span className="label">Pain during (0 to 10)</span>
              <Scale value={rows[details].pain} onChange={(pain) => patchRow(details, (r) => ({ ...r, pain }))} max={10} label="Pain during exercise" danger />
            </div>
            <div>
              <span className="label">Reps left in the tank (0 to 5)</span>
              <Scale value={rows[details].rir} onChange={(rir) => patchRow(details, (r) => ({ ...r, rir }))} max={5} label="Reps in reserve" />
            </div>
            <Field label="Note">
              <input className="field" value={rows[details].note ?? ""} onChange={(e) => patchRow(details, (r) => ({ ...r, note: e.target.value || undefined }))} />
            </Field>
            {rows[details].last.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Last time: {setsLabel(summarizeSets(rows[details].last, settings.bands), measureOf(rows[details].exerciseId))}
              </p>
            )}
            <div className="flex gap-2">
              <Button
                variant="danger"
                onClick={() => {
                  if (recordedSets(rows[details]).length && !window.confirm("Remove this exercise and its sets from this page?")) return;
                  commit(rows.filter((_, j) => j !== details));
                  setDetails(null);
                }}
              >
                Remove
              </Button>
              <Button variant="primary" className="flex-1" onClick={() => setDetails(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={picking} onClose={() => setPicking(false)} title="Add exercise">
        <Picker exercises={exercises} used={new Set(rows.map((r) => r.exerciseId))} onPick={addExercise} />
      </Modal>
    </div>
  );
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function DateHeader({ date, today, marked, onGo }: { date: string; today: string; marked: Set<string>; onGo: (d: string) => void }) {
  const { y, m, d } = parseISODate(date);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const monday = addDays(date, -weekday);
  const nextWeek = addDays(date, 7);
  const arrow = "flex h-11 w-6 shrink-0 items-center justify-center text-muted-foreground disabled:opacity-25";
  return (
    <header className="flex items-center gap-3 pb-4 sm:gap-6">
      <label className="relative w-[84px] shrink-0 cursor-pointer text-center">
        <span className="block font-display text-[52px] leading-[0.95]">{d}</span>
        <span className="block font-script text-[27px] leading-[1.1]">{MONTH_NAMES[m - 1].toLowerCase()}</span>
        <input
          type="date"
          aria-label="Choose a date"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={date}
          max={today}
          onClick={(e) => e.currentTarget.showPicker?.()}
          onChange={(e) => e.target.value && onGo(e.target.value)}
        />
      </label>
      <nav aria-label="Week" className="flex min-w-0 flex-1 items-center">
        <button type="button" className={arrow} aria-label="Previous week" onClick={() => onGo(addDays(date, -7))}>
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="grid flex-1 grid-cols-7">
          {WEEKDAYS.map((name, i) => {
            const dd = addDays(monday, i);
            const current = dd === date;
            return (
              <button
                key={dd}
                type="button"
                disabled={dd > today}
                aria-current={current ? "date" : undefined}
                aria-label={`${formatDate(dd, true)}${marked.has(dd) ? ", logged" : ""}`}
                className="flex min-h-14 flex-col items-center justify-center gap-0.5 text-[11px] disabled:opacity-35"
                onClick={() => onGo(dd)}
              >
                <span className="text-muted-foreground">{name.slice(0, 2)}</span>
                <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-medium tabular-nums", current && "bg-primary text-primary-foreground")}>
                  {parseISODate(dd).d}
                </span>
                <span className={cn("h-1 w-1 rounded-full", marked.has(dd) && "bg-foreground")} />
              </button>
            );
          })}
        </div>
        <button type="button" className={arrow} aria-label="Next week" disabled={date === today} onClick={() => onGo(nextWeek > today ? today : nextWeek)}>
          <ChevronRight className="h-4 w-4" />
        </button>
      </nav>
    </header>
  );
}

function PainToday({ date }: { date: string }) {
  const checkin = useLiveQuery(async () => (await db.checkins.get(date)) ?? null, [date]);

  async function set(painRest: number | undefined) {
    await db.transaction("rw", db.checkins, async () => {
      const current = await db.checkins.get(date);
      const next = { ...current, date, painRest };
      delete next.demo;
      if (painRest === undefined && next.painSleep === undefined && !next.rom) await db.checkins.delete(date);
      else await db.checkins.put(next);
    });
  }

  return (
    <section aria-label="Pain at rest" className="border-b border-border py-3 md:border-t-[1.5px] md:border-t-foreground">
      <div className="flex items-baseline justify-between">
        <p className="label mb-0">Pain at rest</p>
        <Link to={`/checkin?date=${date}`} className="py-1 text-sm underline underline-offset-4">
          Sleep, motion, strength
        </Link>
      </div>
      <div role="radiogroup" aria-label="Pain at rest, 0 to 10" className="-mx-1 grid grid-cols-11">
        {Array.from({ length: 11 }, (_, n) => {
          const active = checkin?.painRest === n;
          return (
            <button key={n} type="button" role="radio" aria-checked={active} className="flex h-11 items-center justify-center text-[15px] tabular-nums" onClick={() => set(active ? undefined : n)}>
              <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", active && (n >= 5 ? "bg-pink font-semibold text-white" : "bg-primary font-semibold text-primary-foreground"))}>{n}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function LoadText({ load, bands }: { load: Load; bands: Band[] }) {
  if (load.kind === "none") return <>BW</>;
  if (load.kind === "lb")
    return (
      <>
        {load.value}
        <span className="ml-0.5 text-[11px] font-normal">lb</span>
      </>
    );
  return (
    <span className="flex min-w-0 items-center gap-1 text-[13px]">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-black/20" style={{ background: bands.find((b) => b.color === load.color)?.hex }} />
      <span className="truncate">{load.color}</span>
    </span>
  );
}

function ExerciseRow({
  index,
  row,
  exercise,
  bands,
  cell,
  typed,
  early,
  onTick,
  onDetails,
  onCell,
}: {
  index: number;
  row: PlannerRow;
  exercise?: Exercise;
  bands: Band[];
  cell: Cell | null;
  typed: string | null;
  early?: number;
  onTick: () => void;
  onDetails: () => void;
  onCell: (set: number, field: "load" | "amount") => void;
}) {
  const measure = exercise?.measure ?? "reps";
  const key = amountKey(measure);
  const name = exercise?.name ?? "Unknown exercise";
  const done = isDone(row);
  const tooEarly = exercise?.allowedFromPhase !== undefined && early !== undefined && exercise.allowedFromPhase > early;

  return (
    <section aria-label={name} className="border-b border-foreground/60 md:grid md:grid-cols-[210px_minmax(0,1fr)]">
      <div className="flex items-center gap-1 md:border-r md:border-border md:pr-2">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={row.last.length ? `${name}: same as last time` : `${name}: start`}
          className="-ml-2 flex h-12 w-10 shrink-0 items-center justify-center"
          onClick={onTick}
        >
          <span className={cn("flex h-5 w-5 items-center justify-center border border-foreground", done && "bg-primary text-primary-foreground")}>
            {done && <Check className="h-4 w-4" strokeWidth={2.5} />}
          </span>
        </button>
        <button type="button" className="flex min-h-12 min-w-0 flex-1 items-center justify-between gap-3 text-left md:flex-col md:items-start md:justify-center md:gap-0" onClick={onDetails}>
          <span className="min-w-0 text-[15px] font-semibold leading-tight">
            {name}
            {tooEarly && <span className="ml-2 whitespace-nowrap text-xs font-normal text-destructive">Phase {exercise!.allowedFromPhase}+</span>}
          </span>
          <span className="shrink-0 text-sm text-muted-foreground underline decoration-border underline-offset-4">{row.pain === undefined ? "Pain?" : `Pain ${row.pain}`}</span>
        </button>
      </div>

      <div className="grid grid-cols-5 border-t border-border md:border-t-0">
        {Array.from({ length: columnCount(row) }, (_, set) => {
          const s = row.sets[set];
          const planned = set < row.last.length || recordedSets(row).length > 0 ? suggestion(row, set, measure) : {};
          // Only pencil in sets that were done last time; the rest stay blank paper.
          const grey = set < row.last.length ? planned : {};
          const box = (field: "load" | "amount") => {
            const active = cell?.set === set && cell.field === field;
            const typing = active && typed !== null;
            const value = field === "load" ? s?.load : s?.[key];
            const ghost = field === "load" ? grey.load : grey[key];
            const shown = value ?? ghost;
            const unit = field === "load" ? "weight" : key;
            const spoken = shown === undefined ? "blank" : typeof shown === "number" ? shown : loadLabel(shown);
            return (
              <button
                type="button"
                aria-label={`${name}, set ${set + 1} ${unit}: ${spoken}${value === undefined && ghost !== undefined ? " last time" : ""}`}
                className={cn(
                  "flex h-11 min-w-0 items-center justify-center px-1 text-[16px] tabular-nums",
                  field === "load" && "border-b border-border/70 md:border-r md:border-b-0",
                  value === undefined ? "text-ghost" : "font-semibold text-foreground",
                  active && "bg-accent outline-2 -outline-offset-2 outline-foreground",
                )}
                onClick={() => onCell(set, field)}
              >
                {typing ? (
                  typed
                ) : shown === undefined ? (
                  <span className="text-[11px] text-ghost">{field === "load" ? "wt" : key === "seconds" ? "sec" : "rep"}</span>
                ) : typeof shown === "number" ? (
                  <>
                    {shown}
                    {key === "seconds" && <span className="ml-0.5 text-[11px] font-normal">s</span>}
                  </>
                ) : (
                  <LoadText load={shown} bands={bands} />
                )}
              </button>
            );
          };
          return (
            <div
              key={set}
              id={`set-${index}-${set}`}
              className={cn("min-w-0 scroll-mt-40 scroll-mb-[350px]", set % 5 !== 0 && "border-l border-border", set >= 5 && "border-t border-border")}
            >
              <p className="border-b border-border/70 py-0.5 text-center text-[11px] text-muted-foreground">Set {set + 1}</p>
              <div className="grid md:grid-cols-2">
                {box("load")}
                {box("amount")}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function Picker({ exercises, used, onPick }: { exercises: Exercise[]; used: Set<number>; onPick: (e: Exercise) => void }) {
  const [query, setQuery] = useState("");
  const [measure, setMeasure] = useState<Measure>("load");
  const q = query.trim().toLowerCase();
  const list = exercises.filter((e) => !e.archived && !used.has(e.id!) && e.name.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name));
  const exact = exercises.some((e) => e.name.toLowerCase() === q);

  async function create(category: Category) {
    const ex: Exercise = { name: query.trim(), category, measure, archived: false };
    const id = (await db.exercises.add(ex)) as number;
    onPick({ ...ex, id });
  }

  return (
    <div>
      <input className="field" placeholder="Search, or type a new name" aria-label="Search exercises" value={query} onChange={(e) => setQuery(e.target.value)} />
      <ul className="mt-2">
        {list.map((e) => (
          <li key={e.id}>
            <button type="button" className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-border text-left text-[15px]" onClick={() => onPick(e)}>
              {e.name} <span className="text-sm text-muted-foreground">{CATEGORY_LABELS[e.category]}</span>
            </button>
          </li>
        ))}
      </ul>
      {q && !exact && (
        <div className="mt-5 space-y-3">
          <p className="text-[15px]">
            Create <strong>{query.trim()}</strong>
          </p>
          <label className="flex items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={measure === "seconds"} onChange={(e) => setMeasure(e.target.checked ? "seconds" : "load")} />
            It's a timed hold
          </label>
          <p className="label">Tap its type to add it</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => (
              <Button key={c} onClick={() => create(c)}>
                {CATEGORY_LABELS[c]}
              </Button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
