import { ArrowLeft, Printer } from "lucide-react";
import { Link } from "react-router";
import { Button } from "@/components/app/ui";
import { useAllLogs, usePhaseStatus, useToday } from "@/hooks";
import { addDays, dateRange, formatDate, postOpDay, weekAndDay } from "@/lib/dates";
import { loadLabel, strengthSeries } from "@/lib/stats";
import { REPAIR_LABELS, type Settings } from "@/lib/types";

/** Printable two-week summary to bring to PT. Light, plain styling so it prints well. */
export function Summary({ settings }: { settings: Settings }) {
  const today = useToday();
  const logs = useAllLogs();
  const phase = usePhaseStatus(today);
  if (!logs) return null;

  const start = addDays(today, -13);
  const days = dateRange(start, today).reverse();
  const inRange = (d: string) => d >= start && d <= today;
  const exName = new Map(logs.exercises.map((e) => [e.id, e]));
  const sessions = logs.sessions.filter((s) => inRange(s.date));
  const checkins = logs.checkins.filter((c) => inRange(c.date));
  const strength = strengthSeries(logs.strength.filter((s) => inRange(s.date)), settings.bands);
  const day = postOpDay(settings.surgeryDate, today);
  const wd = weekAndDay(day);
  const totalSets = logs.entries.filter((e) => sessions.some((s) => s.id === e.sessionId)).reduce((n, e) => n + (e.sets || 0), 0);
  const upcoming = logs.milestones.filter((m) => m.date && m.date >= today && !m.done).sort((a, b) => a.date!.localeCompare(b.date!));

  const th = "border-b border-neutral-300 px-2 py-1.5 text-left font-semibold";
  const td = "border-b border-neutral-200 px-2 py-1.5 align-top";

  return (
    <div className="min-h-dvh bg-white text-[13px] text-neutral-900 print:text-[11px]">
      <div className="no-print sticky top-0 flex items-center justify-between gap-2 border-b border-neutral-200 bg-white/95 px-4 py-3 backdrop-blur">
        <Link to="/settings" className="inline-flex items-center gap-1 text-sm font-semibold text-neutral-600">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <Button variant="primary" className="min-h-9 bg-[#84CC16] text-black" onClick={() => window.print()}>
          <Printer className="h-4 w-4" /> Print or save PDF
        </Button>
      </div>

      <div className="mx-auto max-w-[800px] px-6 py-6">
        <h1 className="text-2xl font-bold tracking-tight">Shoulder rehab: two-week summary</h1>
        <p className="mt-1 text-neutral-600">
          {formatDate(start, true)} to {formatDate(today, true)}
        </p>

        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-neutral-200 p-3 sm:grid-cols-3">
          <p><span className="text-neutral-500">Surgery:</span> {formatDate(settings.surgeryDate, true)}</p>
          <p><span className="text-neutral-500">Side:</span> {settings.side === "left" ? "Left" : "Right"}</p>
          <p><span className="text-neutral-500">Repair:</span> {REPAIR_LABELS[settings.repairType]}</p>
          <p><span className="text-neutral-500">Today:</span> Day {day}{wd && ` (week ${wd.week}, day ${wd.day})`}</p>
          <p>
            <span className="text-neutral-500">Phase:</span>{" "}
            {phase?.status.shown ? `${phase.status.shown.number} · ${phase.status.shown.name}` : "–"}
            {phase?.status.source === "pt" ? " (PT cleared)" : phase?.status.shown ? " (typical estimate)" : ""}
          </p>
          <p><span className="text-neutral-500">Sessions:</span> {sessions.length} · {totalSets} sets</p>
          {settings.surgeon && <p><span className="text-neutral-500">Surgeon:</span> {settings.surgeon}</p>}
          {settings.pt && <p><span className="text-neutral-500">PT:</span> {settings.pt}</p>}
        </div>

        <h2 className="mt-6 mb-2 text-base font-bold">Exercise sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-neutral-500">No sessions in these two weeks.</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Exercise</th>
                <th className={th}>Sets × reps</th>
                <th className={th}>Load</th>
                <th className={th}>RIR</th>
                <th className={th}>Pain</th>
                <th className={th}>Note</th>
              </tr>
            </thead>
            <tbody>
              {days.flatMap((d) =>
                sessions
                  .filter((s) => s.date === d)
                  .flatMap((s) =>
                    logs.entries
                      .filter((e) => e.sessionId === s.id)
                      .map((e, i) => {
                        const ex = exName.get(e.exerciseId);
                        return (
                          <tr key={`${s.id}-${i}`} className="break-inside-avoid">
                            <td className={td}>{i === 0 ? formatDate(d) : ""}</td>
                            <td className={td}>{ex?.name ?? "?"}</td>
                            <td className={`${td} tabular-nums`}>
                              {e.sets} × {ex?.measure === "seconds" ? `${e.seconds ?? "–"}s` : (e.reps ?? "–")}
                            </td>
                            <td className={td}>{e.load.kind === "none" ? "" : loadLabel(e.load)}</td>
                            <td className={`${td} tabular-nums`}>{e.rir ?? ""}</td>
                            <td className={`${td} tabular-nums`}>{e.pain !== undefined ? `${e.pain}/10` : ""}</td>
                            <td className={td}>{[i === 0 ? s.note : undefined, e.note].filter(Boolean).join(" | ")}</td>
                          </tr>
                        );
                      }),
                  ),
              )}
            </tbody>
          </table>
        )}

        <h2 className="mt-6 mb-2 text-base font-bold">Daily check-ins</h2>
        {checkins.length === 0 ? (
          <p className="text-neutral-500">No check-ins in these two weeks.</p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Pain at rest</th>
                <th className={th}>Pain in sleep</th>
                <th className={th}>Flexion</th>
                <th className={th}>ER side</th>
                <th className={th}>ER 90°</th>
                <th className={th}>IR</th>
              </tr>
            </thead>
            <tbody>
              {[...checkins].sort((a, b) => b.date.localeCompare(a.date)).map((c) => (
                <tr key={c.date} className="tabular-nums">
                  <td className={td}>{formatDate(c.date)}</td>
                  <td className={td}>{c.painRest ?? ""}</td>
                  <td className={td}>{c.painSleep ?? ""}</td>
                  <td className={td}>{c.rom?.flexion !== undefined ? `${c.rom.flexion}°` : ""}</td>
                  <td className={td}>{c.rom?.erSide !== undefined ? `${c.rom.erSide}°` : ""}</td>
                  <td className={td}>{c.rom?.er90 !== undefined ? `${c.rom.er90}°` : ""}</td>
                  <td className={td}>{c.rom?.ir !== undefined ? `${c.rom.ir}°` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {strength.length > 0 && (
          <>
            <h2 className="mt-6 mb-2 text-base font-bold">Strength (one-arm external rotation)</h2>
            <ul className="list-disc pl-5">
              {strength.map((s) => (
                <li key={s.date}>
                  {formatDate(s.date)}: repaired side {s.percent}% of the other side (≈{s.repairedLb} lb vs ≈{s.otherLb} lb)
                </li>
              ))}
            </ul>
          </>
        )}

        {upcoming.length > 0 && (
          <>
            <h2 className="mt-6 mb-2 text-base font-bold">Coming up</h2>
            <ul className="list-disc pl-5">
              {upcoming.map((m) => (
                <li key={m.id}>
                  {formatDate(m.date!, true)}: {m.label}
                </li>
              ))}
            </ul>
          </>
        )}

        <h2 className="mt-6 mb-2 text-base font-bold">Questions for my PT</h2>
        <div className="h-24 rounded-lg border border-dashed border-neutral-300" />
        {settings.notes && <p className="mt-4 text-neutral-600">Notes: {settings.notes}</p>}
      </div>
    </div>
  );
}
