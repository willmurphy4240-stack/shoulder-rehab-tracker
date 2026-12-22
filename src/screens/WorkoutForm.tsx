import Dexie from "dexie";
import { useLiveQuery } from "dexie-react-hooks";
import { useState, type FormEvent } from "react";
import { db } from "@/lib/db";
import { formatPace, getTrainingType, TRAINING_TYPES, type TrainingDetails, type TrainingExercise, type TrainingLog, type TrainingType } from "@/lib/training";

function positive(value: string): number | undefined {
  const n = Number(value);
  return n > 0 && Number.isFinite(n) ? n : undefined;
}

export function WorkoutForm({ date, planned, entry, onSave, onCancel }: {
  date: string; planned?: TrainingType; entry?: TrainingLog; onSave: () => void; onCancel: () => void;
}) {
  const [type, setType] = useState(entry?.type ?? planned ?? "other");
  const [exercises, setExercises] = useState<TrainingExercise[]>(entry?.exercises ?? []);
  const [distance, setDistance] = useState(String(entry?.distanceMi ?? ""));
  const [minutes, setMinutes] = useState(entry?.durationSeconds === undefined ? "" : String(Math.floor(entry.durationSeconds / 60)));
  const [seconds, setSeconds] = useState(entry?.durationSeconds === undefined ? "" : String(entry.durationSeconds % 60));
  const [intervals, setIntervals] = useState(entry?.intervals ?? "");
  const [note, setNote] = useState(entry?.note ?? "");
  const [hyrox, setHyrox] = useState(entry?.hyrox === true);
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const last = useLiveQuery(() => db.trainingLogs.where("[type+date]")
    .between([type, Dexie.minKey], [type, Dexie.maxKey], true, true).reverse().first(), [type]);
  const templates = useLiveQuery(() => db.trainingTemplates.where("type").equals(type).toArray(), [type], []);
  const kind = getTrainingType(type).kind;
  const duration = positive(String(Number(minutes) * 60 + Number(seconds)));
  const pace = formatPace(positive(distance), duration);

  function load(details: TrainingDetails) {
    setType(details.type);
    setExercises(details.exercises?.map((exercise) => ({ ...exercise })) ?? []);
    setDistance(String(details.distanceMi ?? ""));
    setMinutes(details.durationSeconds === undefined ? "" : String(Math.floor(details.durationSeconds / 60)));
    setSeconds(details.durationSeconds === undefined ? "" : String(details.durationSeconds % 60));
    setIntervals(details.intervals ?? "");
    setNote("");
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const distanceMi = positive(distance);
    if (kind === "run" && (distance !== "" || minutes !== "" || seconds !== "") && (!distanceMi || !duration)) {
      setError("Enter both a positive distance and duration to record your run stats.");
      return;
    }
    if (saveTemplate && !templateName.trim()) {
      setError("Enter a name for the template.");
      return;
    }
    const details: TrainingDetails = { type };
    if (kind === "strength" && exercises.length) details.exercises = exercises.map((exercise) => ({ ...exercise, name: exercise.name.trim() }));
    if (details.exercises?.some((exercise) => !exercise.name)) {
      setError("Enter a name for each exercise.");
      return;
    }
    if (kind === "run" && distanceMi && duration) {
      details.distanceMi = distanceMi;
      details.durationSeconds = duration;
    }
    if (type === "speed" && intervals.trim()) details.intervals = intervals.trim();
    setSaving(true);
    setError("");
    try {
      await db.transaction("rw", [db.trainingLogs, db.trainingTemplates], async () => {
        const workout: TrainingLog = { ...details, date, note: note.trim() || undefined, hyrox: hyrox || undefined };
        if (entry?.id === undefined) await db.trainingLogs.add(workout);
        else await db.trainingLogs.put({ ...workout, id: entry.id });
        if (saveTemplate) await db.trainingTemplates.add({ ...details, name: templateName.trim() });
      });
      onSave();
    } catch {
      setError("Couldn’t save the workout. Try again.");
      setSaving(false);
    }
  }

  return (
    <form onSubmit={save} className="journal-form" aria-label={entry ? "Edit workout" : "Log a workout"}>
      <fieldset disabled={saving} className="journal-fields">
        {!entry && <div className="journal-start">
          {planned && <button type="button" className="journal-secondary" onClick={() => load({ type: planned })}>Use planned session</button>}
          <button type="button" className="journal-secondary" disabled={!last || last.type !== type} onClick={() => { if (last?.type === type) load(last); }}>Copy last {getTrainingType(type).label.toLowerCase()}</button>
          <button type="button" className="journal-secondary" onClick={() => load({ type })}>Start from scratch</button>
        </div>}
        <label>Workout type<select value={type} onChange={(event) => {
          const next = event.target.value as TrainingType;
          if (getTrainingType(next).kind !== kind) {
            setExercises([]); setDistance(""); setMinutes(""); setSeconds("");
          }
          if (next !== "speed") setIntervals("");
          setType(next);
          setError("");
        }}>
          {TRAINING_TYPES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select></label>
        {!entry && templates.some((template) => template.type === type) && <label>Use saved template<select value="" onChange={(event) => {
          const template = templates.find((item) => item.id === Number(event.target.value) && item.type === type);
          if (template) load(template);
        }}>
          <option value="">Choose a template</option>
          {templates.filter((template) => template.type === type).map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
        </select></label>}
        {kind === "strength" && <div className="journal-fields">
          {exercises.map((exercise, index) => {
            const patch = (change: Partial<TrainingExercise>) => setExercises((items) => items.map((item, i) => i === index ? { ...item, ...change } : item));
            return <fieldset className="journal-exercise journal-fields" key={index}>
              <legend>Exercise {index + 1}</legend>
              <label>Exercise name<input value={exercise.name} required onChange={(event) => patch({ name: event.target.value })} /></label>
              <div className="journal-numbers">
                <label>Sets<input type="number" min="1" inputMode="numeric" value={exercise.sets ?? ""} onChange={(e) => patch({ sets: positive(e.target.value) })} /></label>
                <label>Reps<input type="number" min="1" inputMode="numeric" value={exercise.reps ?? ""} onChange={(e) => patch({ reps: positive(e.target.value) })} /></label>
                <label>Weight (lb)<input type="number" min="0" step="any" inputMode="decimal" value={exercise.weightLb ?? ""} onChange={(e) => patch({ weightLb: e.target.value === "" ? undefined : Number(e.target.value) })} /></label>
              </div>
              <button type="button" className="journal-secondary" onClick={() => setExercises((items) => items.filter((_, i) => i !== index))}>Remove exercise</button>
            </fieldset>;
          })}
          <button type="button" className="journal-secondary" onClick={() => setExercises((items) => [...items, { name: "" }])}>+ Add exercise</button>
        </div>}
        {kind === "run" && <>
          <div className="journal-numbers">
            <label>Distance (mi)<input type="number" min="0" step="any" inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value)} /></label>
            <label>Minutes<input type="number" min="0" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
            <label>Seconds<input type="number" min="0" max="59" inputMode="numeric" value={seconds} onChange={(e) => setSeconds(e.target.value)} /></label>
          </div>
          {pace && <p className="journal-status" aria-live="polite">Average pace: {pace}</p>}
          {type === "speed" && <label>Interval notes<textarea rows={2} value={intervals} onChange={(e) => setIntervals(e.target.value)} placeholder="e.g. 6 × 400 m, 90 sec recovery" /></label>}
        </>}
        <label>Note (optional)<textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} placeholder="How did it go?" /></label>
        <label className="journal-checkbox"><input type="checkbox" checked={hyrox} onChange={(event) => setHyrox(event.target.checked)} /> Tag as HYROX work</label>
        {type === "other" && <p className="journal-status">For station practice, name the station in your note.</p>}
        <label className="journal-checkbox"><input type="checkbox" checked={saveTemplate} onChange={(event) => setSaveTemplate(event.target.checked)} /> Save as reusable template</label>
        {saveTemplate && <label>Template name<input required value={templateName} onChange={(event) => setTemplateName(event.target.value)} /></label>}
        {error && <p role="alert">{error}</p>}
        <div className="journal-form-actions">
          <button type="submit" className="journal-primary">{saving ? "Saving…" : entry ? "Save changes" : "Save workout"}</button>
          <button type="button" className="journal-cancel" onClick={onCancel}>Cancel</button>
        </div>
      </fieldset>
    </form>
  );
}
