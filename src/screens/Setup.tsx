import { Link } from "react-router";
import { useState } from "react";
import { Button, Card, Field, Segmented } from "@/components/app/ui";
import { db, initializeApp } from "@/lib/db";
import { isValidISODate, todayInAppZone } from "@/lib/dates";
import { useCloud } from "@/lib/cloud";
import { seedDemoData } from "@/lib/demo";
import { REPAIR_LABELS, type RepairType, type Settings, type Side } from "@/lib/types";

export interface SetupValues {
  surgeryDate: string;
  side: Side;
  repairType: RepairType;
  surgeon?: string;
  pt?: string;
  notes?: string;
}

/** The setup fields, shared by first-run setup and Settings. */
export function SetupFields({ value, onChange }: { value: SetupValues; onChange: (v: SetupValues) => void }) {
  const set = (patch: Partial<SetupValues>) => onChange({ ...value, ...patch });
  return (
    <div className="space-y-4">
      <Field label="Surgery date (day 0)">
        <input type="date" className="field" required value={value.surgeryDate} onChange={(e) => set({ surgeryDate: e.target.value })} />
      </Field>
      <div>
        <span className="label">Which shoulder</span>
        <Segmented
          label="Which shoulder"
          value={value.side}
          onChange={(side) => set({ side })}
          options={[
            { value: "left", label: "Left" },
            { value: "right", label: "Right" },
          ]}
        />
      </div>
      <div>
        <span className="label">Repair type</span>
        <Segmented
          label="Repair type"
          value={value.repairType}
          onChange={(repairType) => set({ repairType })}
          options={(Object.keys(REPAIR_LABELS) as RepairType[]).map((k) => ({ value: k, label: REPAIR_LABELS[k] }))}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Surgeon (optional)">
          <input className="field" value={value.surgeon ?? ""} onChange={(e) => set({ surgeon: e.target.value || undefined })} />
        </Field>
        <Field label="Physical therapist (optional)">
          <input className="field" value={value.pt ?? ""} onChange={(e) => set({ pt: e.target.value || undefined })} />
        </Field>
      </div>
      <Field label="Notes (optional)">
        <textarea className="field min-h-20" value={value.notes ?? ""} onChange={(e) => set({ notes: e.target.value || undefined })} />
      </Field>
    </div>
  );
}

export function Setup() {
  const [value, setValue] = useState<SetupValues>({ surgeryDate: "", side: "right", repairType: "other" });
  const [demo, setDemo] = useState(true);
  const { status } = useCloud();
  const [saving, setSaving] = useState(false);
  const valid = isValidISODate(value.surgeryDate);

  async function save() {
    if (!valid) return;
    setSaving(true);
    await initializeApp(db, value as Partial<Settings> & { surgeryDate: string });
    if (demo) await seedDemoData(db, todayInAppZone());
  }

  return (
    <div className="mx-auto max-w-[560px] px-4 py-10">
      <div className="mb-6">
        <h1 className="font-display text-[40px] leading-[1.1]">Shoulder Rehab Tracker</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {status === "off" ? (
            "Everything stays on this device. No account, no analytics, no cloud."
          ) : (
            <>
              Used this before?{" "}
              <Link to="/settings" className="text-foreground underline underline-offset-4">
                Sign in to get your data back
              </Link>
              .
            </>
          )}
        </p>
      </div>
      <Card title="Your surgery">
        <SetupFields value={value} onChange={setValue} />
        <label className="mt-5 flex items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--primary)]" checked={demo} onChange={(e) => setDemo(e.target.checked)} />
          <span>
            Add 3 weeks of example logs so the charts aren't empty
            <span className="block text-xs text-muted-foreground">They're marked as examples and you can clear them in one tap.</span>
          </span>
        </label>
        <Button variant="primary" className="mt-6 w-full" disabled={!valid || saving} onClick={save}>
          Start tracking
        </Button>
      </Card>
    </div>
  );
}
