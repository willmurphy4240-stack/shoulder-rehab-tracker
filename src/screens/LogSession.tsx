import { useLiveQuery } from "dexie-react-hooks";
import { ChevronDown, ChevronUp, Copy, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Button, Card, Empty, Field, LoadInput, NumberInput, PageHeader, Scale } from "@/components/app/ui";
import { usePhaseStatus, useToday } from "@/hooks";
import { db, deleteSession, lastSessionTemplate, saveSession, type DraftEntry } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { loadLabel } from "@/lib/stats";
import { CATEGORY_LABELS, type Category, type Exercise, type Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

function newEntry(ex: Exercise): DraftEntry {
  return {
    exerciseId: ex.id!,
    sets: 3,
    reps: ex.measure === "seconds" ? undefined : 10,
    seconds: ex.measure === "seconds" ? 30 : undefined,
    load: ex.measure === "load" ? { kind: "band", color: "Yellow" } : { kind: "none" },
  };
}

export function LogSession({ settings }: { settings: Settings }) {
  const { id } = useParams();
  const sessionId = id ? Number(id) : undefined;
  const today = useToday();
  const navigate = useNavigate();
  const phase = usePhaseStatus(today);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);

  const [date, setDate] = useState(today);
  const [note, setNote] = useState("");
  const [entries, setEntries] = useState<DraftEntry[]>([]);
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(sessionId === undefined);
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [hasLast, setHasLast] = useState(false);

  useEffect(() => {
    lastSessionTemplate(db, sessionId).then((t) => setHasLast(t.length > 0));
    if (sessionId === undefined) return;
    (async () => {
      const s = await db.sessions.get(sessionId);
      if (!s) return navigate("/history", { replace: true });
      setDate(s.date);
      setNote(s.note ?? "");
      const es = await db.entries.where("sessionId").equals(sessionId).sortBy("id");
      setEntries(es.map(({ id: _id, sessionId: _s, ...rest }) => rest));
      setLoaded(true);
    })();
  }, [sessionId, navigate]);

  const byId = useMemo(() => new Map((exercises ?? []).map((e) => [e.id!, e])), [exercises]);
  const shownPhase = phase?.status.shown?.number;

  async function repeatLast() {
    const template = await lastSessionTemplate(db, sessionId);
    setEntries(template);
    setOpenIndex(null);
  }

  function update(i: number, patch: Partial<DraftEntry>) {
    setEntries((list) => list.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  }

  async function save() {
    setSaving(true);
    await saveSession(db, { id: sessionId, date, note: note.trim() || undefined }, entries);
    navigate("/shoulder");
  }

  async function remove() {
    if (sessionId === undefined) return;
    if (!window.confirm("Delete this session? This can't be undone.")) return;
    await deleteSession(db, sessionId);
    navigate("/history");
  }

  if (!loaded || !exercises) return null;

  return (
    <div className="space-y-3">
      <PageHeader
        title={sessionId ? "Edit session" : "Log session"}
        subtitle={formatDate(date, true)}
        action={
          hasLast && (
            <Button className="min-h-9 text-xs" onClick={repeatLast}>
              <Copy className="h-4 w-4" /> Repeat last session
            </Button>
          )
        }
      />

      <Card>
        <Field label="Date">
          <input type="date" className="field" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </Card>

      {entries.length === 0 && <Empty>Add exercises, or tap "Repeat last session".</Empty>}

      {entries.map((entry, i) => {
        const ex = byId.get(entry.exerciseId);
        const open = openIndex === i;
        const early = ex?.allowedFromPhase !== undefined && shownPhase !== undefined && ex.allowedFromPhase > shownPhase;
        const amount = ex?.measure === "seconds" ? `${entry.seconds ?? "–"}s` : `${entry.reps ?? "–"}`;
        return (
          <section key={i} className="bento-card overflow-hidden" aria-label={ex?.name ?? "Exercise"}>
            <button type="button" className="flex w-full items-center gap-3 px-5 py-4 text-left" onClick={() => setOpenIndex(open ? null : i)} aria-expanded={open}>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{ex?.name ?? "Unknown exercise"}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {entry.sets} × {amount}
                  {entry.load.kind !== "none" && ` · ${loadLabel(entry.load)}`}
                  {entry.pain !== undefined && ` · pain ${entry.pain}/10`}
                  {entry.rir !== undefined && ` · RIR ${entry.rir}`}
                </p>
              </div>
              {early && <span className="pill">Phase {ex!.allowedFromPhase}+</span>}
              {open ? <ChevronUp className="h-5 w-5 text-muted-foreground" /> : <ChevronDown className="h-5 w-5 text-muted-foreground" />}
            </button>
            {open && ex && (
              <div className="space-y-4 border-t border-border px-5 pt-4 pb-5">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Sets">
                    <NumberInput value={entry.sets} onChange={(v) => update(i, { sets: v ?? 0 })} ariaLabel="Sets" />
                  </Field>
                  {ex.measure === "seconds" ? (
                    <Field label="Seconds">
                      <NumberInput value={entry.seconds} onChange={(v) => update(i, { seconds: v })} ariaLabel="Seconds" />
                    </Field>
                  ) : (
                    <Field label="Reps">
                      <NumberInput value={entry.reps} onChange={(v) => update(i, { reps: v })} ariaLabel="Reps" />
                    </Field>
                  )}
                </div>
                <div>
                  <span className="label">Load</span>
                  <LoadInput value={entry.load} onChange={(load) => update(i, { load })} bands={settings.bands} label="Load" />
                </div>
                <div>
                  <span className="label">Reps in reserve</span>
                  <Scale value={entry.rir} onChange={(rir) => update(i, { rir })} max={5} label="Reps in reserve" />
                </div>
                <div>
                  <span className="label">Pain during exercise (0–10)</span>
                  <Scale value={entry.pain} onChange={(pain) => update(i, { pain })} max={10} label="Pain during exercise" danger />
                </div>
                <Field label="Note">
                  <input className="field" value={entry.note ?? ""} onChange={(e) => update(i, { note: e.target.value || undefined })} />
                </Field>
                <Button variant="danger" className="min-h-9 text-xs" onClick={() => { setEntries((l) => l.filter((_, j) => j !== i)); setOpenIndex(null); }}>
                  <Trash2 className="h-4 w-4" /> Remove exercise
                </Button>
              </div>
            )}
          </section>
        );
      })}

      <Button className="w-full" onClick={() => setPicking((p) => !p)}>
        <Plus className="h-4 w-4" /> Add exercise
      </Button>

      {picking && (
        <ExercisePicker
          exercises={exercises.filter((e) => !e.archived)}
          onPick={(ex) => {
            setEntries((l) => [...l, newEntry(ex)]);
            setOpenIndex(entries.length);
            setPicking(false);
          }}
        />
      )}

      <Card>
        <Field label="Session note">
          <textarea className="field min-h-16" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </Card>

      <div className="sticky bottom-[calc(76px+env(safe-area-inset-bottom))] z-10 flex gap-2 pt-1">
        {sessionId !== undefined && (
          <Button variant="danger" onClick={remove} aria-label="Delete session">
            <Trash2 className="h-4 w-4" />
          </Button>
        )}
        <Button variant="primary" className="flex-1 shadow-lg" disabled={saving || entries.length === 0 || !date} onClick={save}>
          Save session
        </Button>
      </div>
    </div>
  );
}

function ExercisePicker({ exercises, onPick }: { exercises: Exercise[]; onPick: (e: Exercise) => void }) {
  const groups = (Object.keys(CATEGORY_LABELS) as Category[])
    .map((c) => ({ c, list: exercises.filter((e) => e.category === c).sort((a, b) => a.name.localeCompare(b.name)) }))
    .filter((g) => g.list.length);
  return (
    <Card label="Pick an exercise">
      <div className="space-y-4">
        {groups.map(({ c, list }) => (
          <div key={c}>
            <p className="label uppercase tracking-wider">{CATEGORY_LABELS[c]}</p>
            <div className="flex flex-wrap gap-2">
              {list.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onPick(e)}
                  className={cn("rounded-full border border-border bg-secondary px-3 py-2 text-sm hover:border-primary")}
                >
                  {e.name}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
