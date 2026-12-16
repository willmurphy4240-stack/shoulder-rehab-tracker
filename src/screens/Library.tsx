import { useLiveQuery } from "dexie-react-hooks";
import { Archive, ArchiveRestore, Pencil, Plus } from "lucide-react";
import { useState } from "react";
import { Button, Card, Field, Modal, PageHeader, Segmented } from "@/components/app/ui";
import { db } from "@/lib/db";
import { sortPhases } from "@/lib/phases";
import { CATEGORY_LABELS, MEASURE_LABELS, type Category, type Exercise, type Measure } from "@/lib/types";
import { cn } from "@/lib/utils";

const blank: Exercise = { name: "", category: "cuff", measure: "reps", archived: false };

export function Library() {
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const phases = useLiveQuery(async () => sortPhases(await db.phases.toArray()), []);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Exercise | null>(null);

  if (!exercises || !phases) return null;
  const list = exercises.filter((e) => showArchived || !e.archived);

  async function save() {
    if (!editing || !editing.name.trim()) return;
    const record = { ...editing, name: editing.name.trim() };
    if (record.allowedFromPhase === undefined) delete record.allowedFromPhase;
    await db.exercises.put(record);
    setEditing(null);
  }

  return (
    <div className="space-y-3">
      <PageHeader
        title="Exercises"
        subtitle={`${exercises.filter((e) => !e.archived).length} active`}
        action={
          <Button variant="primary" className="min-h-9 text-xs" onClick={() => setEditing({ ...blank })}>
            <Plus className="h-4 w-4" /> New
          </Button>
        }
      />
      <label className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
        <input type="checkbox" className="h-4 w-4 accent-[var(--primary)]" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
        Show archived
      </label>

      {(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => {
        const items = list.filter((e) => e.category === c).sort((a, b) => a.name.localeCompare(b.name));
        if (!items.length) return null;
        return (
          <Card key={c} title={CATEGORY_LABELS[c]}>
            <ul className="divide-y divide-border">
              {items.map((e) => (
                <li key={e.id} className={cn("flex items-center gap-2 py-2.5", e.archived && "opacity-50")}>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{e.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {MEASURE_LABELS[e.measure]}
                      {e.allowedFromPhase !== undefined && ` · from phase ${e.allowedFromPhase}`}
                      {e.archived && " · archived"}
                    </p>
                  </div>
                  <button type="button" aria-label={`Edit ${e.name}`} className="p-2 text-muted-foreground hover:text-foreground" onClick={() => setEditing({ ...e })}>
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label={e.archived ? `Restore ${e.name}` : `Archive ${e.name}`}
                    className="p-2 text-muted-foreground hover:text-foreground"
                    onClick={() => db.exercises.update(e.id!, { archived: !e.archived })}
                  >
                    {e.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        );
      })}

      <Modal open={editing !== null} onClose={() => setEditing(null)} title={editing?.id ? "Edit exercise" : "New exercise"}>
        {editing && (
          <div className="space-y-4">
            <Field label="Name">
              <input className="field" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} autoFocus />
            </Field>
            <div>
              <span className="label">Category</span>
              <Segmented
                label="Category"
                value={editing.category}
                onChange={(category) => setEditing({ ...editing, category })}
                options={(Object.keys(CATEGORY_LABELS) as Category[]).map((c) => ({ value: c, label: CATEGORY_LABELS[c] }))}
              />
            </div>
            <div>
              <span className="label">Measured in</span>
              <Segmented
                label="Measured in"
                value={editing.measure}
                onChange={(measure) => setEditing({ ...editing, measure })}
                options={(Object.keys(MEASURE_LABELS) as Measure[]).map((m) => ({ value: m, label: MEASURE_LABELS[m] }))}
              />
            </div>
            <Field label="Allowed from phase (your tag, optional)">
              <select
                className="field"
                value={editing.allowedFromPhase ?? ""}
                onChange={(e) => setEditing({ ...editing, allowedFromPhase: e.target.value === "" ? undefined : Number(e.target.value) })}
              >
                <option value="">No tag</option>
                {phases.map((p) => (
                  <option key={p.number} value={p.number}>
                    Phase {p.number} · {p.name}
                  </option>
                ))}
              </select>
            </Field>
            <Button variant="primary" className="w-full" onClick={save} disabled={!editing.name.trim()}>
              Save
            </Button>
          </div>
        )}
      </Modal>
    </div>
  );
}
