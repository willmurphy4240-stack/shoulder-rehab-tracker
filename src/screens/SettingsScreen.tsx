import { useLiveQuery } from "dexie-react-hooks";
import { Download, FileJson, Moon, Plus, Printer, Sun, Trash2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import { Button, Card, Field, NumberInput, PageHeader } from "@/components/app/ui";
import { useToday } from "@/hooks";
import { buildCsv, exportBackup, restoreBackup, saveFile, validateBackup } from "@/lib/backup";
import { db } from "@/lib/db";
import { formatDate, isValidISODate } from "@/lib/dates";
import { CloudCard } from "@/components/app/CloudCard";
import { useCloud } from "@/lib/cloud";
import { clearDemoData, hasDemoData } from "@/lib/demo";
import { DEFAULT_BANDS } from "@/lib/defaults";
import { DEFAULT_PHASES, sortPhases, type Phase } from "@/lib/phases";
import { ROM_FIELDS, type Band, type Settings } from "@/lib/types";
import { SetupFields, type SetupValues } from "./Setup";

export function SettingsScreen({ settings }: { settings: Settings }) {
  const today = useToday();
  const [setup, setSetup] = useState<SetupValues>({
    surgeryDate: settings.surgeryDate,
    side: settings.side,
    repairType: settings.repairType,
    surgeon: settings.surgeon,
    pt: settings.pt,
    notes: settings.notes,
  });
  const [setupSaved, setSetupSaved] = useState(false);
  const update = (patch: Partial<Settings>) => db.settings.update("settings", patch);

  return (
    <div className="space-y-3">
      <PageHeader title="Settings" subtitle={useCloudCopy()} />

      <Link to="/exercises" className="flex min-h-14 items-center justify-between border-t-[1.5px] border-foreground font-semibold">
        PT exercise list <span className="text-sm font-normal text-muted-foreground underline underline-offset-4">Edit</span>
      </Link>

      <Card title="Surgery details">
        <SetupFields value={setup} onChange={(v) => { setSetup(v); setSetupSaved(false); }} />
        <Button
          variant="primary"
          className="mt-5 w-full"
          disabled={!isValidISODate(setup.surgeryDate)}
          onClick={async () => {
            await update({ ...setup });
            setSetupSaved(true);
          }}
        >
          {setupSaved ? "Saved" : "Save surgery details"}
        </Button>
      </Card>

      <Card title="Display and target">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm">Paper</span>
            <Button className="min-h-9 text-xs" onClick={() => update({ theme: settings.theme === "night" ? "paper" : "night" })}>
              {settings.theme === "night" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {settings.theme === "night" ? "Use white paper" : "Use black paper"}
            </Button>
          </div>
          <Field label="Weekly PT session target">
            <NumberInput value={settings.weeklyTarget} min={1} onChange={(v) => v && v > 0 && update({ weeklyTarget: v })} ariaLabel="Weekly PT session target" />
          </Field>
        </div>
      </Card>

      <Card title="Range of motion goals" label="Range of motion goals">
        <p className="mb-3 text-xs text-muted-foreground">Set these with your PT. They show as a line on the Progress page chart.</p>
        <div className="grid grid-cols-2 gap-3">
          {ROM_FIELDS.map((f) => (
            <Field key={f.key} label={`${f.label} (°)`}>
              <NumberInput
                value={settings.romGoals[f.key]}
                onChange={(v) => update({ romGoals: { ...settings.romGoals, [f.key]: v } })}
                ariaLabel={`${f.label} goal`}
              />
            </Field>
          ))}
        </div>
      </Card>

      <PhaseEditor today={today} />
      <BandEditor bands={settings.bands} onChange={(bands) => update({ bands })} />
      <CloudCard />
      <DataCard today={today} />

      <p className="px-1 pb-2 text-center text-xs text-muted-foreground">
        No accounts, analytics or cloud sync. Phase names are labels only, not medical advice.
      </p>
    </div>
  );
}

function PhaseEditor({ today }: { today: string }) {
  const phases = useLiveQuery(async () => sortPhases(await db.phases.toArray()), []);
  const clearances = useLiveQuery(() => db.clearances.orderBy("date").reverse().toArray(), []);
  if (!phases || !clearances) return null;

  const save = (number: number, patch: Partial<Phase>) => db.phases.update(number, patch);

  async function add() {
    const number = Math.max(0, ...phases!.map((p) => p.number)) + 1;
    const startWeek = Math.max(0, ...phases!.map((p) => p.startWeek)) + 4;
    await db.phases.add({ number, name: `Phase ${number}`, startWeek });
  }

  async function reset() {
    if (!window.confirm("Reset the phase table to the defaults?")) return;
    await db.transaction("rw", db.phases, async () => {
      await db.phases.clear();
      await db.phases.bulkAdd(DEFAULT_PHASES);
    });
  }

  return (
    <Card
      title="Phase table"
      label="Phase table"
      action={
        <Button className="min-h-9 text-xs" onClick={reset}>
          Reset
        </Button>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">Each phase runs from its start week until the next one starts. Week 0 is surgery week.</p>
      <div className="space-y-2">
        {phases.map((p) => (
          <div key={p.number} className="flex items-center gap-2">
            <span className="w-7 shrink-0 text-center text-sm font-bold tabular-nums text-muted-foreground">{p.number}</span>
            <input className="field min-w-0 flex-1 py-2" aria-label={`Phase ${p.number} name`} value={p.name} onChange={(e) => save(p.number, { name: e.target.value })} />
            <div className="w-24 shrink-0">
              <NumberInput value={p.startWeek} min={0} onChange={(v) => v !== undefined && save(p.number, { startWeek: v })} ariaLabel={`Phase ${p.number} start week`} />
            </div>
            <button type="button" aria-label={`Delete phase ${p.number}`} className="p-2 text-muted-foreground hover:text-destructive" onClick={() => db.phases.delete(p.number)}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
        <p className="pl-9 text-[11px] text-muted-foreground">Name · start week</p>
      </div>
      <Button className="mt-3 min-h-9 text-xs" onClick={add}>
        <Plus className="h-4 w-4" /> Add phase
      </Button>

      <h3 className="mt-6 mb-2 text-sm font-semibold">PT clearances</h3>
      {clearances.length === 0 ? (
        <p className="text-xs text-muted-foreground">None yet. Use "PT cleared me" on the Progress page.</p>
      ) : (
        <ul className="space-y-1">
          {clearances.map((c) => (
            <li key={c.id} className="flex items-center justify-between text-sm">
              <span>
                Phase {c.phaseNumber} · {formatDate(c.date, true)}
                {c.date > today && <span className="text-muted-foreground"> (future)</span>}
              </span>
              <button type="button" aria-label="Delete clearance" className="p-2 text-muted-foreground hover:text-destructive" onClick={() => db.clearances.delete(c.id!)}>
                <Trash2 className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function BandEditor({ bands, onChange }: { bands: Band[]; onChange: (b: Band[]) => void }) {
  const set = (i: number, patch: Partial<Band>) => onChange(bands.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  return (
    <Card
      title="Bands"
      label="Bands"
      action={
        <Button className="min-h-9 text-xs" onClick={() => window.confirm("Reset bands to the defaults?") && onChange(DEFAULT_BANDS)}>
          Reset
        </Button>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Approximate pull in lb, used to compare bands and your two sides. Colors mean different strengths by brand: in this
        default (TheraBand-style) order, yellow is lighter than red. Edit to match the bands at your gym and PT.
      </p>
      <div className="space-y-2">
        {bands.map((b, i) => (
          <div key={i} className="flex items-center gap-2">
            <input type="color" aria-label={`${b.color} swatch`} className="h-10 w-10 shrink-0 cursor-pointer border border-border bg-transparent" value={b.hex} onChange={(e) => set(i, { hex: e.target.value })} />
            <input className="field min-w-0 flex-1 py-2" aria-label="Band name" value={b.color} onChange={(e) => set(i, { color: e.target.value })} />
            <div className="w-24 shrink-0">
              <NumberInput value={b.lb} step={0.1} onChange={(v) => v !== undefined && set(i, { lb: v })} ariaLabel={`${b.color} lb`} />
            </div>
            <button type="button" aria-label={`Delete ${b.color}`} className="p-2 text-muted-foreground hover:text-destructive" onClick={() => onChange(bands.filter((_, j) => j !== i))}>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
      <Button className="mt-3 min-h-9 text-xs" onClick={() => onChange([...bands, { color: "New band", lb: 5, hex: "#888888" }])}>
        <Plus className="h-4 w-4" /> Add band
      </Button>
    </Card>
  );
}

export function BackupScreen() {
  const today = useToday();
  return (
    <>
      <PageHeader title="Settings" subtitle={useCloudCopy()} />
      <Link to="/shoulder" className="flex min-h-14 items-center border-t-[1.5px] border-foreground font-semibold underline underline-offset-4">
        Set up shoulder tracking
      </Link>
      <CloudCard />
      <DataCard today={today} showRehab={false} />
    </>
  );
}

/** Where the data lives right now */
function useCloudCopy() {
  const { email } = useCloud();
  return email ? "Saved on this device and backed up to your account." : "Everything is stored only on this device.";
}

function DataCard({ today, showRehab = true }: { today: string; showRehab?: boolean }) {
  const demo = useLiveQuery(() => hasDemoData(db), []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function exportCsv() {
    const [exercises, sessions, entries, checkins, strength] = await Promise.all([
      db.exercises.toArray(),
      db.sessions.toArray(),
      db.entries.toArray(),
      db.checkins.toArray(),
      db.strength.toArray(),
    ]);
    await saveFile(`shoulder-rehab-logs-${today}.csv`, buildCsv({ exercises, sessions, entries, checkins, strength }), "text/csv");
  }

  async function exportJson() {
    const backup = await exportBackup(db);
    await saveFile(`shoulder-rehab-backup-${today}.json`, JSON.stringify(backup, null, 2), "application/json");
  }

  async function onRestoreFile(file: File) {
    setMessage(null);
    try {
      const parsed = JSON.parse(await file.text());
      const error = validateBackup(parsed);
      if (error) return setMessage(error);
      const when = new Date(parsed.exportedAt).toLocaleString();
      const legacy = parsed.version === 1;
      const count = `${parsed.data.sessions.length} rehab sessions${legacy ? "" : `, ${parsed.data.trainingLogs.length} workouts, ${parsed.data.trainingTemplates.length} templates`}`;
      const warning = legacy ? "Replace shoulder data? Your training journal will stay as it is." : "Replace shoulder and training data on this device?";
      if (!window.confirm(`${warning}\n\nBackup from ${when}: ${count}.\n\nThis can't be undone.`)) return;
      await restoreBackup(db, parsed);
      setMessage(`Restored ${count} from the backup.`);
    } catch {
      setMessage("Couldn't read that file. Pick a .json backup made by this app.");
    }
  }

  return (
    <Card title="Export and backup" label="Export and backup">
      <div className="grid gap-2 sm:grid-cols-2">
        <Button onClick={exportJson}>
          <FileJson className="h-4 w-4" /> Back up (JSON)
        </Button>
        <Button onClick={() => fileRef.current?.click()}>
          <Upload className="h-4 w-4" /> Restore from backup
        </Button>
        {showRehab && <>
          <Button onClick={exportCsv}>
            <Download className="h-4 w-4" /> Export logs (CSV)
          </Button>
          <Link to="/summary" className="inline-flex min-h-11 items-center justify-center gap-2 border border-foreground/60 px-4 text-sm font-semibold">
            <Printer className="h-4 w-4" /> 2-week PT summary
          </Link>
        </>}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onRestoreFile(f);
          e.target.value = "";
        }}
      />
      {message && <p className="mt-3 text-sm" role="status">{message}</p>}
      <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
        To see your phone's logs on your laptop: tap Back up on the phone and save the file to OneDrive (or email it to
        yourself), then open this app on the laptop and tap Restore. Restoring replaces what's on that device.
      </p>
      {showRehab && demo && (
        <Button variant="danger" className="mt-4 w-full" onClick={() => clearDemoData(db)}>
          <Trash2 className="h-4 w-4" /> Clear example data
        </Button>
      )}
    </Card>
  );
}
