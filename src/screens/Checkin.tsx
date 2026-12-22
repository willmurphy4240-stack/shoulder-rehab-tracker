import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button, Card, Field, LoadInput, NumberInput, PageHeader, Scale } from "@/components/app/ui";
import { useToday } from "@/hooks";
import { db } from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { ROM_FIELDS, type Load, type Rom, type Settings } from "@/lib/types";

export function Checkin({ settings }: { settings: Settings }) {
  const today = useToday();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [date, setDate] = useState(params.get("date") ?? today);
  const [painRest, setPainRest] = useState<number | undefined>();
  const [painSleep, setPainSleep] = useState<number | undefined>();
  const [rom, setRom] = useState<Rom>({});
  const [strengthOn, setStrengthOn] = useState(false);
  const [repaired, setRepaired] = useState<Load>({ kind: "band", color: "Yellow" });
  const [other, setOther] = useState<Load>({ kind: "band", color: "Red" });
  const [strengthId, setStrengthId] = useState<number | undefined>();
  const [saved, setSaved] = useState(false);

  // Load whatever was already saved for this date.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const c = await db.checkins.get(date);
      const s = await db.strength.where("date").equals(date).first();
      if (cancelled) return;
      setPainRest(c?.painRest);
      setPainSleep(c?.painSleep);
      setRom(c?.rom ?? {});
      setStrengthOn(Boolean(s));
      setStrengthId(s?.id);
      if (s) {
        setRepaired(s.repaired);
        setOther(s.other);
      }
      setSaved(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [date]);

  async function save() {
    const cleanRom = Object.fromEntries(Object.entries(rom).filter(([, v]) => typeof v === "number")) as Rom;
    const hasCheckin = painRest !== undefined || painSleep !== undefined || Object.keys(cleanRom).length > 0;
    await db.transaction("rw", [db.checkins, db.strength], async () => {
      if (hasCheckin) await db.checkins.put({ date, painRest, painSleep, rom: Object.keys(cleanRom).length ? cleanRom : undefined });
      else await db.checkins.delete(date);
      if (strengthOn) {
        const record = strengthId !== undefined ? { id: strengthId, date, repaired, other } : { date, repaired, other };
        const id = await db.strength.put(record);
        setStrengthId(id as number);
      } else if (strengthId !== undefined) {
        await db.strength.delete(strengthId);
        setStrengthId(undefined);
      }
    });
    setSaved(true);
    navigate(date === today ? "/" : `/?date=${date}`);
  }

  const repairedSide = settings.side === "left" ? "Left (repaired)" : "Right (repaired)";
  const otherSide = settings.side === "left" ? "Right" : "Left";

  return (
    <div className="space-y-3">
      <PageHeader title="Daily check-in" subtitle={`${formatDate(date, true)} · everything here is optional`} />

      <Card>
        <Field label="Date">
          <input type="date" className="field" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </Field>
      </Card>

      <Card title="Pain">
        <div className="space-y-4">
          <div>
            <span className="label">At rest (0–10)</span>
            <Scale value={painRest} onChange={setPainRest} max={10} label="Pain at rest" danger />
          </div>
          <div>
            <span className="label">During sleep (0–10)</span>
            <Scale value={painSleep} onChange={setPainSleep} max={10} label="Pain during sleep" danger />
          </div>
        </div>
      </Card>

      <Card title="Range of motion (degrees)">
        <div className="grid grid-cols-2 gap-3">
          {ROM_FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              <NumberInput value={rom[f.key]} onChange={(v) => setRom((r) => ({ ...r, [f.key]: v }))} ariaLabel={f.label} placeholder="°" />
            </Field>
          ))}
        </div>
      </Card>

      <Card
        title="Strength check"
        action={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5 accent-[var(--primary)]" checked={strengthOn} onChange={(e) => setStrengthOn(e.target.checked)} />
            Include
          </label>
        }
      >
        <p className="text-xs text-muted-foreground">The heaviest band or weight you use for one-arm external rotation on each side.</p>
        {strengthOn && (
          <div className="mt-4 space-y-4">
            <div>
              <span className="label">{repairedSide}</span>
              <LoadInput value={repaired} onChange={setRepaired} bands={settings.bands} label="Repaired side" />
            </div>
            <div>
              <span className="label">{otherSide}</span>
              <LoadInput value={other} onChange={setOther} bands={settings.bands} label="Other side" />
            </div>
          </div>
        )}
      </Card>

      <div className="sticky bottom-[calc(64px+env(safe-area-inset-bottom))] z-10 pt-1">
        <Button variant="primary" className="w-full" onClick={save}>
          {saved ? "Saved" : "Save check-in"}
        </Button>
      </div>
    </div>
  );
}
