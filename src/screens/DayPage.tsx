import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { SetSheet } from "@/components/app/SetSheet";
import { Button, Field, NumberInput } from "@/components/app/ui";
import { usePhaseStatus, usePlan, useToday } from "@/hooks";
import { addDays, daysBetween, formatDate, isValidISODate, parseISODate, postOpDay, weekAndDay } from "@/lib/dates";
import { db, deleteSession, previousWork, saveSession } from "@/lib/db";
import { DEFAULT_BANDS } from "@/lib/defaults";
import {
  blockWeek,
  BLOCK_WEEKS,
  isLightWeek,
  lastLift,
  LIST_FOR,
  liftSets,
  nextTarget,
  canPush,
  currentPlan,
  plannedDay,
  pushedFrom,
  pushWeek,
  runTarget,
  sameName,
  swapItem,
  withMeasure,
  type Plan,
  type PlanItem,
  type PlanList,
  type PtKind,
} from "@/lib/plan";
import { convertRow, recordedSets, writtenRows, type PlannerRow } from "@/lib/planner";
import { amountOf, amountPatch, entrySets, isDistance, measureOf, setsLabel, summarizeSets, UNIT_SHORT } from "@/lib/stats";
import { didRun, formatPace, getTrainingType, TRAINING_TYPES, type TrainingExercise, type TrainingLog, type TrainingType } from "@/lib/training";
import type { Band, Exercise, Session, Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Small per-day choices: which workout, which PT list, and exercises added or skipped. */
const dayStore = {
  get<T>(key: string): T | null {
    try {
      return JSON.parse(localStorage.getItem(`day:${key}`) ?? "null") as T | null;
    } catch {
      return null;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem(`day:${key}`, JSON.stringify(value));
    } catch {
      /* only a convenience */
    }
  },
};

/** The workout on a day, counting a change made on this device. */
const workoutOn = (plan: Plan, date: string): TrainingType | "rest" => dayStore.get<TrainingType | "rest">(`${date}:type`) ?? plannedDay(plan, date).type ?? "rest";

/** Changes one list of the weekly plan. */
async function editList(list: PlanList, fn: (items: PlanItem[]) => PlanItem[]) {
  await db.transaction("rw", db.plan, async () => {
    const current = currentPlan(await db.plan.get("plan"));
    await db.plan.put({ ...current, lists: { ...current.lists, [list]: fn(current.lists[list]) } });
  });
}

/** Runs saves one after another and reports whether the last one worked. */
function useSaveQueue() {
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [failed, setFailed] = useState(false);
  const save = (fn: () => Promise<void>) => {
    queue.current = queue.current.then(fn).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  };
  return { save, failed };
}

export function DayPage({ settings }: { settings: Settings | null }) {
  const today = useToday();
  const plan = usePlan();
  const [params, setParams] = useSearchParams();
  const asked = params.get("date");
  const date = asked && isValidISODate(asked) ? asked : today;
  const sessions = useLiveQuery(() => db.sessions.toArray(), []);
  const logs = useLiveQuery(() => db.trainingLogs.toArray(), []);
  if (!plan || !sessions || !logs) return null;

  const go = (d: string) => setParams(d === today ? {} : { date: d });
  const marked = new Set([...sessions.map((s) => s.date), ...logs.map((l) => l.date)]);
  return (
    <div>
      <DateHeader plan={plan} date={date} today={today} marked={marked} onGo={go} />
      <Day key={date} date={date} today={today} settings={settings} plan={plan} sessions={sessions} logs={logs} onGo={go} />
    </div>
  );
}

function Day({ date, today, settings, plan, sessions, logs, onGo }: { date: string; today: string; settings: Settings | null; plan: Plan; sessions: Session[]; logs: TrainingLog[]; onGo: (d: string) => void }) {
  const planned = plannedDay(plan, date);
  const future = date > today;
  const phase = usePhaseStatus(today);
  const [ptChoice, setPtChoice] = useState(() => dayStore.get<PtKind | "off">(`${date}:pt`));
  const [typeChoice, setTypeChoice] = useState(() => dayStore.get<TrainingType | "rest">(`${date}:type`));
  /** Which sheet has its number pad open */
  const [pad, setPad] = useState<string | null>(null);

  const onDate = logs.filter((l) => l.date === date).sort((a, b) => a.id! - b.id!);
  const ptSessions = sessions.filter((s) => s.date === date).sort((a, b) => a.id! - b.id!);
  // A past day logged before this plan existed opens on what was actually done.
  const loggedType = date < today && onDate.length && !onDate.some((l) => l.type === planned.type) ? onDate[0].type : null;
  const type = typeChoice === "rest" ? null : (typeChoice ?? loggedType ?? planned.type);
  const pt = ptChoice === "off" ? null : (ptChoice ?? planned.pt ?? (ptSessions.length ? "strength" : null));
  const primary = onDate.find((l) => l.type === type);
  // A tempo run can sit under the day's lifting instead of replacing it.
  const [tempoAdded, setTempoAdded] = useState(() => dayStore.get<boolean>(`${date}:addTempo`) === true);
  const canAddTempo = type !== null && getTrainingType(type).kind === "strength";
  const tempoLog = canAddTempo ? onDate.find((l) => l.type === "tempo") : undefined;
  const showTempo = canAddTempo && (tempoAdded || tempoLog !== undefined);
  const extras = onDate.filter((l) => l !== primary && l !== tempoLog);

  const week = blockWeek(plan, date);
  const toRace = daysBetween(date, plan.race.date);
  const day = settings ? postOpDay(settings.surgeryDate, date) : null;
  const wd = day !== null ? weekAndDay(day) : null;
  const shown = phase?.status.shown;
  const bands = settings?.bands ?? DEFAULT_BANDS;
  const sheet = (id: string) => ({ active: pad === id, onActive: (open: boolean) => setPad((p) => (open ? id : p === id ? null : p)) });
  const common = { date, today, plan, bands, logs };

  function choosePt(v: PtKind | "off") {
    setPad(null);
    setPtChoice(v);
    dayStore.set(`${date}:pt`, v);
  }
  function addTempo(on: boolean) {
    setPad(null);
    setTempoAdded(on);
    dayStore.set(`${date}:addTempo`, on);
  }
  async function push(on: boolean) {
    const from = on ? date : pushedFrom(plan, date);
    if (from) await db.transaction("rw", db.plan, async () => db.plan.put(pushWeek(currentPlan(await db.plan.get("plan")), from, on)));
  }
  /** Trades this coming workout with today's; one already recorded today isn't planned again. */
  function doToday() {
    const now = workoutOn(plan, today);
    dayStore.set(`${date}:type`, logs.some((l) => l.date === today && l.type === now) ? "rest" : now);
    dayStore.set(`${today}:type`, type);
    onGo(today);
  }
  function chooseType(v: TrainingType | "rest") {
    setPad(null);
    setTypeChoice(v);
    dayStore.set(`${date}:type`, v);
  }

  return (
    <div>
      <div className="grid border-t-[1.5px] border-foreground md:grid-cols-2 md:gap-6 md:border-t-0">
        <section aria-label="Overview" className="border-b border-border py-3 md:border-t-[1.5px] md:border-t-foreground">
          {toRace >= 0 && (
            <p className="text-[15px] font-medium">
              {plan.race.name} {toRace === 0 ? "is today" : `in ${toRace} day${toRace === 1 ? "" : "s"}`}
              {week !== null && <span className="font-normal text-muted-foreground">, week {week} of {BLOCK_WEEKS}{isLightWeek(plan, date) && ", recovery week"}</span>}
            </p>
          )}
          {wd && (
            <p className="text-sm text-muted-foreground">
              Day {day} post-op{date === today && shown && `. Phase ${shown.number}, ${shown.name} (${phase?.status.source === "pt" ? "PT cleared" : "typical, confirm with your PT"})`}
            </p>
          )}
          {pushedFrom(plan, date) !== null ? (
            <p className="text-sm text-muted-foreground">
              This week is pushed back a day.{" "}
              <button type="button" className="min-h-9 underline underline-offset-4" onClick={() => void push(false)}>
                Undo
              </button>
            </p>
          ) : (
            date >= today && canPush(plan, date) && !onDate.length && (
              <button type="button" className="min-h-9 text-sm text-muted-foreground underline underline-offset-4" onClick={() => void push(true)}>
                Push the rest of the week back a day
              </button>
            )
          )}
        </section>
        {settings && !future && <PainToday date={date} />}
      </div>

      {future && (
        <div className="mt-4 text-sm text-muted-foreground">
          <p>Coming up. You can swap exercises now, and record on the day.</p>
          {type && type !== workoutOn(plan, today) && (
            <Button variant="primary" className="mt-3" onClick={doToday}>
              Do this workout today
            </Button>
          )}
        </div>
      )}

      <div>
        {settings ? (
          <>
            <SectionHead title={pt ? `PT ${pt}` : "PT"} note={pt ? undefined : "Off day"}>
              <Choice label="PT today" value={pt ?? "off"} onChange={(v) => choosePt(v as PtKind | "off")} options={[["strength", "Strength"], ["mobility", "Mobility"], ["off", "Off"]]} />
            </SectionHead>
            {pt && <PtPart key={pt} {...common} kind={pt} sessionId={ptSessions[0]?.id} bandsOwner={settings} {...sheet("pt")} />}
            {ptSessions.slice(1).map((s) => (
              <div key={s.id}>
                <SectionHead title="PT, second session" />
                <PtPart {...common} kind={null} sessionId={s.id} bandsOwner={settings} {...sheet(`pt-${s.id}`)} />
              </div>
            ))}
          </>
        ) : (
          <SectionHead title="PT">
            <Link to="/shoulder" className="py-2 text-sm underline underline-offset-4">
              Set up shoulder tracking
            </Link>
          </SectionHead>
        )}

        <SectionHead title={type ? getTrainingType(type).label : "Rest day"}>
          <Choice label="Workout today" value={type ?? "rest"} onChange={(v) => chooseType(v as TrainingType | "rest")} options={[...TRAINING_TYPES.map((t) => [t.id, t.label] as [string, string]), ["rest", "Rest day"]]} />
        </SectionHead>
        {type ? (
          <WorkoutPart key={type} {...common} type={type} logId={primary?.id} {...sheet("workout")} />
        ) : (
          <p className="py-4 text-sm text-muted-foreground">Nothing planned. An easy walk is plenty.</p>
        )}
        {showTempo && (
          <>
            <SectionHead title="Tempo run">
              {!tempoLog && (
                <button type="button" className="min-h-9 text-sm text-muted-foreground underline underline-offset-4" onClick={() => addTempo(false)}>
                  Remove
                </button>
              )}
            </SectionHead>
            <WorkoutPart {...common} type="tempo" logId={tempoLog?.id} {...sheet("tempo")} />
          </>
        )}
        {canAddTempo && !showTempo && (
          <button type="button" className="mt-4 min-h-11 text-[15px] font-medium underline underline-offset-4" onClick={() => addTempo(true)}>
            Add a tempo run
          </button>
        )}
        {extras.map((l) => (
          <div key={l.id}>
            <SectionHead title={`Also logged: ${getTrainingType(l.type).label}`} />
            <WorkoutPart {...common} type={l.type} logId={l.id} extra {...sheet(`log-${l.id}`)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function SectionHead({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <div className="mt-7 flex min-h-11 items-end justify-between gap-3 border-b-[1.5px] border-foreground pb-1">
      <h2 className="font-display text-[26px] leading-none">
        {title}
        {note && <span className="ml-2 font-sans text-sm text-muted-foreground">{note}</span>}
      </h2>
      {children}
    </div>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <label className="relative flex min-h-9 items-center text-sm text-muted-foreground underline underline-offset-4">
      Change
      <select aria-label={label} className="absolute inset-0 w-full cursor-pointer opacity-0" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

interface PartProps {
  date: string;
  today: string;
  plan: Plan;
  bands: Band[];
  logs: TrainingLog[];
  active: boolean;
  onActive: (open: boolean) => void;
}

const range = (item: PlanItem) => `${item.min === item.max ? item.min : `${item.min} to ${item.max}`}${item.measure === "seconds" ? " sec" : isDistance(item.measure) ? ` ${UNIT_SHORT[item.measure]}` : ""}`;

/** Notes about reps don't apply to a distance. */
const cueFor = (item: PlanItem) => (isDistance(item.measure) && item.cue?.startsWith("Reps") ? undefined : item.cue);

/** What a page lists: today's own list if it was changed, else the plan; plus anything already recorded. */
function mergeRows<T>(items: PlanItem[], saved: T[], nameOf: (t: T) => string, toRow: (item: PlanItem, saved?: T) => PlannerRow, loose: (saved: T) => PlannerRow): PlannerRow[] {
  const left = [...saved];
  const rows = items.map((item) => {
    const i = left.findIndex((s) => sameName(nameOf(s), item.name));
    return toRow(item, i >= 0 ? left.splice(i, 1)[0] : undefined);
  });
  return [...rows, ...left.map(loose)];
}

const itemFromName = (name: string, like?: PlanItem): PlanItem => ({
  name,
  // A stand-in for something counted by distance is usually counted in reps.
  measure: like && !isDistance(like.measure) ? like.measure : "load",
  sets: like?.sets ?? 3,
  min: like && !isDistance(like.measure) ? like.min : 8,
  max: like && !isDistance(like.measure) ? like.max : 12,
  step: like?.step || 5,
  cue: undefined,
  swaps: like ? [like.name, ...(like.swaps ?? []).filter((s) => !sameName(s, name))] : undefined,
});

// ---- PT ----

function PtPart({ date, today, plan, bands, kind, sessionId, bandsOwner, active, onActive }: PartProps & { kind: PtKind | null; sessionId?: number; bandsOwner: Settings }) {
  const list: PlanList = kind === "mobility" ? "ptMobility" : "ptStrength";
  const store = `${date}:${kind === null ? `pt-${sessionId}` : list}`;
  const future = date > today;
  const doc = useRef<{ id?: number; note?: string }>({ id: sessionId });
  const items = useRef<PlanItem[]>([]);
  const [rows, setRows] = useState<PlannerRow[] | null>(null);
  const [note, setNote] = useState("");
  const [library, setLibrary] = useState<Exercise[]>([]);
  const { save, failed } = useSaveQueue();

  async function rowFor(planned: PlanItem, lib: Exercise[], last: Awaited<ReturnType<typeof previousWork>>["last"]): Promise<PlannerRow> {
    const ex = lib.find((e) => sameName(e.name, planned.name));
    const item = withMeasure(planned, ex?.measure ?? planned.measure);
    const before = ex ? last.get(ex.id!) : undefined;
    const { measure } = item;
    const same = before ? entrySets(before).map((s) => (amountOf(s, measure) === undefined ? { load: s.load, ...amountPatch(measure, item.min) } : s)) : undefined;
    return {
      name: ex?.name ?? item.name,
      measure,
      exerciseId: ex?.id,
      sets: [],
      // PT decides when the shoulder work gets harder, so this repeats last time.
      target: same ?? Array.from({ length: item.sets }, () => amountPatch(measure, item.min)),
      hint: [`${item.sets} × ${range(item)}`, before && `Last ${setsLabel(before, measure)}`, cueFor(item)].filter(Boolean).join(". "),
    };
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = doc.current.id;
      const [lib, session, work] = await Promise.all([db.exercises.toArray(), id ? db.sessions.get(id) : undefined, previousWork(db, date, id)]);
      const entries = id ? await db.entries.where("sessionId").equals(id).sortBy("id") : [];
      const nameOf = (exId: number) => lib.find((e) => e.id === exId)?.name ?? "Unknown exercise";
      const archived = (n: string) => lib.some((e) => e.archived && sameName(e.name, n));
      // A finished past page shows what was done, not what the plan says now.
      const chosen = dayStore.get<PlanItem[]>(store) ?? (kind === null || (session && date < today) ? [] : plan.lists[list].filter((i) => !archived(i.name)));
      const base = new Map(await Promise.all(chosen.map(async (i) => [i.name, await rowFor(i, lib, work.last)] as const)));
      if (cancelled) return;
      const recorded = (e: (typeof entries)[number], r?: PlannerRow): PlannerRow => ({
        target: [],
        ...r,
        name: nameOf(e.exerciseId),
        measure: measureOf(entrySets(e), lib.find((x) => x.id === e.exerciseId)?.measure ?? "reps"),
        exerciseId: e.exerciseId,
        sets: entrySets(e),
        rir: e.rir,
        pain: e.pain,
        note: e.note,
      });
      items.current = chosen;
      setLibrary(lib);
      setNote(session?.note ?? "");
      setRows(mergeRows(chosen, entries, (e) => nameOf(e.exerciseId), (item, e) => (e ? recorded(e, base.get(item.name)) : base.get(item.name)!), (e) => recorded(e)));
    })();
    return () => {
      cancelled = true;
    };
    // Loads once: after that this component owns the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function commit(next: PlannerRow[], nextNote = note) {
    setRows(next);
    setNote(nextNote);
    if (future) return;
    save(async () => {
      const written = writtenRows(next);
      if (!written.length) {
        if (doc.current.id !== undefined) await deleteSession(db, doc.current.id);
        doc.current.id = undefined;
        return;
      }
      const entries = [];
      for (const r of written) {
        let id = r.exerciseId ?? (await db.exercises.toArray()).find((e) => sameName(e.name, r.name))?.id;
        id ??= (await db.exercises.add({ name: r.name, category: kind === "mobility" ? "mobility" : "cuff", measure: r.measure, archived: false })) as number;
        entries.push({ exerciseId: id, ...summarizeSets(recordedSets(r), bandsOwner.bands), rir: r.rir, pain: r.pain, note: r.note || undefined });
      }
      doc.current.id = await saveSession(db, { id: doc.current.id, date, note: nextNote.trim() || undefined }, entries);
    });
  }

  if (!rows) return null;

  const keepList = (next: PlanItem[]) => {
    items.current = next;
    dayStore.set(store, next);
  };
  async function newRow(item: PlanItem) {
    const work = await previousWork(db, date, doc.current.id);
    return rowFor(item, await db.exercises.toArray(), work.last);
  }

  return (
    <>
      <SetSheet
        rows={rows}
        onChange={(next) => {
          if (next.length < rows.length) keepList(items.current.filter((i) => next.some((r) => sameName(r.name, i.name))));
          commit(next);
        }}
        bands={bands}
        active={active}
        onActive={onActive}
        locked={future}
        swapsFor={(name) => items.current.find((i) => sameName(i.name, name))?.swaps ?? library.filter((e) => !e.archived && !rows.some((r) => sameName(r.name, e.name))).map((e) => e.name).slice(0, 6)}
        onSwap={async (i, name, always) => {
          const old = rows[i].name;
          const next = itemFromName(name, items.current.find((x) => sameName(x.name, old)) ?? { name: old, measure: rows[i].measure, sets: 3, min: 10, max: 15, step: 0 });
          if (always) await editList(list, (l) => l.map((x) => (sameName(x.name, old) ? next : x)));
          const keepOld = writtenRows([rows[i]]).length > 0;
          keepList(swapItem(items.current, old, next, keepOld));
          const row = await newRow(next);
          commit(rows.flatMap((r, j) => (j === i ? (keepOld ? [r, row] : [row]) : [r])));
        }}
        onMeasure={async (i, measure) => {
          const row = rows[i];
          const ex = library.find((e) => sameName(e.name, row.name));
          if (ex) {
            await db.exercises.update(ex.id!, { measure });
            setLibrary(await db.exercises.toArray());
          }
          const change = (x: PlanItem) => (sameName(x.name, row.name) ? withMeasure(x, measure) : x);
          if (plan.lists[list].some((x) => sameName(x.name, row.name))) await editList(list, (l) => l.map(change));
          if (items.current.length) keepList(items.current.map(change));
          const item = withMeasure(items.current.find((x) => sameName(x.name, row.name)) ?? { ...itemFromName(row.name), measure: row.measure }, measure);
          const { sets, rir, pain, note } = convertRow(row, measure);
          const fresh = await newRow(item);
          commit(rows.map((r, j) => (j === i ? { ...fresh, exerciseId: row.exerciseId ?? fresh.exerciseId, sets, rir, pain, note } : r)));
        }}
        inPlan={(name) => plan.lists[list].some((x) => sameName(x.name, name))}
        onPlanChange={(i, keep) => togglePlan(list, rows[i], keep)}
        onAdd={(close) => (
          <AddExercise
            names={library.filter((e) => !e.archived && !rows.some((r) => sameName(r.name, e.name))).map((e) => e.name)}
            onPick={async (name, timed) => {
              const item = { ...itemFromName(name), measure: timed ? ("seconds" as const) : (library.find((e) => sameName(e.name, name))?.measure ?? "load"), ...(timed ? { min: 20, max: 30 } : {}), step: 0 };
              close();
              keepList([...items.current, item]);
              commit([...rows, await newRow(item)]);
            }}
          />
        )}
      />
      {writtenRows(rows).length > 0 && <Notes value={note} onChange={(v) => commit(rows, v)} />}
      <SaveError failed={failed} />
    </>
  );
}

const togglePlan = (list: PlanList, row: PlannerRow, keep: boolean) =>
  editList(list, (l) => {
    const rest = l.filter((x) => !sameName(x.name, row.name));
    if (!keep) return rest;
    return rest.length === l.length ? [...l, withMeasure(itemFromName(row.name), row.measure)] : l;
  });

// ---- Lifts and runs ----

function WorkoutPart({ date, today, plan, bands, logs, type, logId, extra = false, active, onActive }: PartProps & { type: TrainingType; logId?: number; extra?: boolean }) {
  const kind = getTrainingType(type).kind;
  const list = LIST_FOR[type];
  const store = `${date}:${extra ? `log-${logId}` : type}`;
  const future = date > today;
  const [log, setLog] = useState<TrainingLog>(() => {
    const found = logs.find((l) => l.id === logId);
    if (!found) return { date, type };
    // Runs logged before ticks existed were done; keep that when neck work is added.
    return kind === "run" ? { ...found, done: didRun(found) || undefined } : found;
  });
  const doc = useRef(log);
  const settled = extra || (logId !== undefined && date < today);
  const [firstItems] = useState<PlanItem[]>(() => dayStore.get<PlanItem[]>(store) ?? (settled || !list ? [] : plan.lists[list]));
  const items = useRef(firstItems);
  const { save, failed } = useSaveQueue();
  const templates = useLiveQuery(() => db.trainingTemplates.where("type").equals(type).toArray(), [type], []);

  function rowFor(item: PlanItem): PlannerRow {
    const last = lastLift(plan, item.name, logs, date, log.id);
    const sets = last ? liftSets(last) : [];
    const goal = nextTarget(item, last && { sets, pain: last.pain }, isLightWeek(plan, date));
    return {
      name: item.name,
      measure: item.measure,
      sets: [],
      target: goal.sets,
      last: last && { date: last.date, sets },
      hint: [`${goal.sets.length} × ${range(item)}`, goal.why ?? cueFor(item)].filter(Boolean).join(". "),
    };
  }
  const lastTime = (name: string) => {
    const last = lastLift(plan, name, logs, date, log.id);
    return last && { date: last.date, sets: liftSets(last) };
  };
  const recorded = (e: TrainingExercise, r?: PlannerRow): PlannerRow => ({
    target: [], last: lastTime(e.name), ...r, measure: measureOf(liftSets(e), e.measure ?? (e.weightLb !== undefined ? "load" : "reps")), name: e.name, sets: liftSets(e), rir: e.rir, pain: e.pain, note: e.note,
  });

  const [rows, setRows] = useState<PlannerRow[]>(() =>
    mergeRows(firstItems, log.exercises ?? [], (e) => e.name, (item, e) => (e ? recorded(e, rowFor(item)) : rowFor(item)), (e) => recorded(e)),
  );

  /** Saves the whole record, or removes it once there's nothing left on it. */
  function commit(patch: Partial<TrainingLog>, nextRows = rows) {
    if (future) return setRows(nextRows);
    const exercises = writtenRows(nextRows).map((r): TrainingExercise => {
      const s = summarizeSets(recordedSets(r), bands);
      return { name: r.name, measure: r.measure, sets: s.sets || undefined, reps: s.reps, weightLb: s.load.kind === "lb" ? s.load.value : undefined, setList: s.setList, rir: r.rir, pain: r.pain, note: r.note || undefined };
    });
    const next: TrainingLog = { ...doc.current, ...patch, exercises: exercises.length ? exercises : undefined };
    doc.current = next;
    setLog(next);
    setRows(nextRows);
    const keep = exercises.length > 0 || next.distanceMi || next.durationSeconds || next.note?.trim() || next.hyrox || next.intervals || next.done;
    save(async () => {
      const id = doc.current.id;
      if (keep) {
        // Read the record again after saving: more may have been typed meanwhile.
        const saved = (await db.trainingLogs.put({ ...next, id })) as number;
        doc.current = { ...doc.current, id: saved };
      } else {
        if (id !== undefined) await db.trainingLogs.delete(id);
        doc.current = { ...doc.current, id: undefined };
      }
      setLog(doc.current);
    });
  }

  const keepList = (next: PlanItem[]) => {
    items.current = next;
    dayStore.set(store, next);
  };
  const all = Object.values(plan.lists).flat();
  /** Counts an exercise by distance if that's how it was done last time. */
  const remembered = (item: PlanItem) => {
    const last = lastLift(plan, item.name, logs, date, log.id);
    const measure = last && measureOf(liftSets(last), item.measure);
    return isDistance(measure) ? withMeasure(item, measure) : item;
  };
  const names = [...new Set([...(["lower", "upper", "back", "neck"] as const).flatMap((l) => plan.lists[l].flatMap((i) => [i.name, ...(i.swaps ?? [])])), ...logs.flatMap((l) => (l.exercises ?? []).map((e) => e.name))])].sort();

  const lifts = (
    <SetSheet
      rows={rows}
      onChange={(next) => {
        if (next.length < rows.length) keepList(items.current.filter((i) => next.some((r) => sameName(r.name, i.name))));
        commit({}, next);
      }}
      bands={bands}
      active={active}
      onActive={onActive}
      locked={future}
      swapsFor={(name) => items.current.find((i) => sameName(i.name, name))?.swaps ?? all.find((i) => sameName(i.name, name))?.swaps ?? []}
      onSwap={async (i, name, always) => {
        const old = rows[i].name;
        const next = remembered(itemFromName(name, items.current.find((x) => sameName(x.name, old)) ?? all.find((x) => sameName(x.name, old))));
        if (always && list) await editList(list, (l) => l.map((x) => (sameName(x.name, old) ? next : x)));
        const keepOld = writtenRows([rows[i]]).length > 0;
        keepList(swapItem(items.current, old, next, keepOld));
        commit({}, rows.flatMap((r, j) => (j === i ? (keepOld ? [r, rowFor(next)] : [rowFor(next)]) : [r])));
      }}
      onMeasure={async (i, measure) => {
        const row = rows[i];
        const change = (x: PlanItem) => (sameName(x.name, row.name) ? withMeasure(x, measure) : x);
        if (list && plan.lists[list].some((x) => sameName(x.name, row.name))) await editList(list, (l) => l.map(change));
        if (items.current.length) keepList(items.current.map(change));
        const item = withMeasure([...items.current, ...all].find((x) => sameName(x.name, row.name)) ?? { ...itemFromName(row.name), measure: row.measure }, measure);
        const { sets, rir, pain, note } = convertRow(row, measure);
        commit({}, rows.map((r, j) => (j === i ? { ...rowFor(item), sets, rir, pain, note } : r)));
      }}
      inPlan={(name) => Boolean(list && plan.lists[list].some((x) => sameName(x.name, name)))}
      onPlanChange={(i, keep) => list && togglePlan(list, rows[i], keep)}
      onAdd={(close) => (
        <AddExercise
          names={names.filter((n) => !rows.some((r) => sameName(r.name, n)))}
          onPick={(name, timed) => {
            const known = all.find((i) => sameName(i.name, name));
            const item = known ?? (timed ? withMeasure(itemFromName(name), "seconds") : remembered(itemFromName(name)));
            close();
            keepList([...items.current, item]);
            commit({}, [...rows, rowFor(item)]);
          }}
        />
      )}
    />
  );

  return (
    <>
      {kind === "run" && (
        <div inert={future} className={cn(future && "opacity-80")}>
          <RunPart plan={plan} type={type} date={date} today={today} logs={logs} log={log} extra={extra} onChange={commit} />
        </div>
      )}
      {kind === "run" && (list || rows.length > 0) && <h3 className="label mt-5 mb-0 border-b border-foreground pb-1.5">Then neck</h3>}
      {(kind !== "run" || list || rows.length > 0) && lifts}
      {templates.length > 0 && !extra && kind === "strength" && !writtenRows(rows).length && (
        <div className="flex flex-wrap gap-x-4 text-sm">
          {templates.map((t) => (
            <button
              key={t.id}
              type="button"
              className="min-h-11 underline underline-offset-4"
              onClick={() => {
                const next = (t.exercises ?? []).map((e): PlanItem => all.find((i) => sameName(i.name, e.name)) ?? { ...itemFromName(e.name), sets: e.sets ?? 3, min: e.reps ?? 8, max: Math.max(12, e.reps ?? 0), startLb: e.weightLb });
                keepList(next);
                setRows(next.map(rowFor));
              }}
            >
              Use template: {t.name}
            </button>
          ))}
        </div>
      )}
      {!future && (log.id !== undefined || kind !== "strength") && (
        <>
          <Notes value={log.note ?? ""} onChange={(note) => commit({ note: note || undefined })} />
          {log.intervals && <p className="mt-2 text-sm text-muted-foreground">Intervals: {log.intervals}</p>}
          <label className="flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={log.hyrox === true} onChange={(e) => commit({ hyrox: e.target.checked || undefined })} />
            HYROX work
          </label>
        </>
      )}
      <SaveError failed={failed} />
    </>
  );
}

function RunPart({ plan, type, date, today, logs, log, extra, onChange }: { plan: Plan; type: TrainingType; date: string; today: string; logs: TrainingLog[]; log: TrainingLog; extra: boolean; onChange: (p: Partial<TrainingLog>) => void }) {
  const target = extra ? null : runTarget(plan, type, date, logs.filter((l) => l.id !== log.id), today);
  const seconds = log.durationSeconds;
  const [min, setMin] = useState(seconds === undefined ? undefined : Math.floor(seconds / 60));
  const [sec, setSec] = useState(seconds === undefined ? undefined : seconds % 60);
  const pace = formatPace(log.distanceMi, log.durationSeconds);
  const done = Boolean(log.done || log.distanceMi || log.durationSeconds);
  const time = (m?: number, s?: number) => {
    setMin(m);
    setSec(s);
    const total = (m ?? 0) * 60 + (s ?? 0);
    onChange({ durationSeconds: total > 0 ? total : undefined });
  };
  const hasStats = Boolean(log.distanceMi || log.durationSeconds);
  return (
    <div className="py-3">
      <button
        type="button"
        role="checkbox"
        aria-checked={done}
        className="flex min-h-12 w-full items-center gap-3 text-left"
        onClick={() => !hasStats && onChange({ done: done ? undefined : true })}
      >
        <span className={cn("flex h-5 w-5 shrink-0 items-center justify-center border border-foreground", done && "bg-primary text-primary-foreground")}>{done && <Check className="h-4 w-4" strokeWidth={2.5} />}</span>
        <span>
          <span className="block text-[17px] font-semibold leading-snug">{target?.title ?? getTrainingType(type).label}</span>
          {target && <span className="block text-sm text-muted-foreground">{target.detail}</span>}
        </span>
      </button>
      <div className="mt-2 grid grid-cols-3 gap-4">
        <Field label="Miles">
          <NumberInput value={log.distanceMi} step={0.01} placeholder={target?.miles ? String(target.miles) : ""} ariaLabel="Miles" onChange={(v) => onChange({ distanceMi: v || undefined })} />
        </Field>
        <Field label="Minutes">
          <NumberInput value={min} ariaLabel="Minutes" onChange={(v) => time(v, sec)} />
        </Field>
        <Field label="Seconds">
          <NumberInput value={sec} ariaLabel="Seconds" onChange={(v) => time(min, v)} />
        </Field>
      </div>
      {pace && <p className="mt-2 text-sm">Average {pace}</p>}
    </div>
  );
}

function Notes({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <label className="mt-4 block">
      <span className="label">Notes</span>
      <textarea className="ruled w-full resize-none bg-transparent" rows={2} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

const SaveError = ({ failed }: { failed: boolean }) => (
  <p role="status" className="text-sm font-semibold text-destructive">
    {failed && "Couldn't save. Check this device's storage."}
  </p>
);

function AddExercise({ names, onPick }: { names: string[]; onPick: (name: string, timed: boolean) => void }) {
  const [query, setQuery] = useState("");
  const [timed, setTimed] = useState(false);
  const q = query.trim();
  const found = names.filter((n) => n.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <input className="field" placeholder="Search, or type a new name" aria-label="Search exercises" value={query} onChange={(e) => setQuery(e.target.value)} />
      {q && !names.some((n) => sameName(n, q)) && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
            Timed hold
          </label>
          <Button variant="primary" onClick={() => onPick(q, timed)}>
            Add “{q}”
          </Button>
        </div>
      )}
      <ul className="mt-2">
        {found.map((n) => (
          <li key={n}>
            <button type="button" className="min-h-12 w-full border-b border-border text-left text-[15px]" onClick={() => onPick(n, false)}>
              {n}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT: Record<TrainingType | "rest", string> = { lower: "Legs", speed: "Speed", upper: "Upper", medium: "Easy", back: "Back", long: "Long", tempo: "Tempo", other: "Other", rest: "Rest" };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function DateHeader({ plan, date, today, marked, onGo }: { plan: Plan; date: string; today: string; marked: Set<string>; onGo: (d: string) => void }) {
  const { y, m, d } = parseISODate(date);
  const weekday = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
  const monday = addDays(date, -weekday);
  const arrow = "flex h-11 w-6 shrink-0 items-center justify-center text-muted-foreground disabled:opacity-25";
  return (
    <header className="flex items-center gap-2 pb-4 sm:gap-6">
      <label className="relative w-[84px] shrink-0 cursor-pointer text-center">
        <span className="block font-display text-[52px] leading-[0.95]">{d}</span>
        <span className="block font-script text-[27px] leading-[1.1]">{MONTH_NAMES[m - 1].toLowerCase()}</span>
        <input
          type="date"
          aria-label="Choose a date"
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          value={date}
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
                aria-current={current ? "date" : undefined}
                aria-label={`${formatDate(dd, true)}${marked.has(dd) ? ", logged" : ""}`}
                className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-[11px]"
                onClick={() => onGo(dd)}
              >
                <span className="text-muted-foreground">{name.slice(0, 2)}</span>
                <span className={cn("flex h-6 w-6 items-center justify-center rounded-full text-[13px] font-medium tabular-nums", current && "bg-primary text-primary-foreground", !current && dd === today && "ring-1 ring-foreground")}>
                  {parseISODate(dd).d}
                </span>
                <span className="text-[9px] sm:text-[11px]">{SHORT[workoutOn(plan, dd)]}</span>
                <span className={cn("h-1 w-1 rounded-full", marked.has(dd) && "bg-foreground")} />
              </button>
            );
          })}
        </div>
        <button type="button" className={arrow} aria-label="Next week" onClick={() => onGo(addDays(date, 7))}>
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
