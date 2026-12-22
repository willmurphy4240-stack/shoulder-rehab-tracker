import { ChevronRight } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo } from "react";
import { Link } from "react-router";
import { Card, Empty, PageHeader } from "@/components/app/ui";
import { useAllLogs } from "@/hooks";
import { formatDate, postOpDay } from "@/lib/dates";
import { db } from "@/lib/db";
import { liftSets } from "@/lib/plan";
import { formatPace, formatRunTime, getTrainingType, type TrainingLog } from "@/lib/training";
import { keepSetsTogether, loadLabel, setsLabel } from "@/lib/stats";
import type { Settings } from "@/lib/types";

export function History({ settings }: { settings: Settings | null }) {
  const logs = useAllLogs();
  const training = useLiveQuery(() => db.trainingLogs.toArray(), []);

  const days = useMemo(() => {
    if (!logs || !training) return [];
    const byDate = new Map<string, { sessions: typeof logs.sessions; checkin?: (typeof logs.checkins)[number]; strength: typeof logs.strength; training: TrainingLog[] }>();
    const get = (d: string) => {
      if (!byDate.has(d)) byDate.set(d, { sessions: [], strength: [], training: [] });
      return byDate.get(d)!;
    };
    for (const s of logs.sessions) get(s.date).sessions.push(s);
    for (const c of logs.checkins) get(c.date).checkin = c;
    for (const st of logs.strength) get(st.date).strength.push(st);
    for (const t of training) get(t.date).training.push(t);
    return [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [logs, training]);

  if (!logs || !training) return null;
  const byId = new Map(logs.exercises.map((e) => [e.id, e]));

  return (
    <div className="space-y-3">
      <PageHeader title="History" subtitle="Tap anything to change it." />
      {days.length === 0 && <Empty>Nothing logged yet.</Empty>}
      {days.map(([date, d]) => (
        <Card key={date} label={formatDate(date, true)}>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">{formatDate(date, true)}</h2>
            <span className="text-xs text-muted-foreground tabular-nums">{settings && `Day ${postOpDay(settings.surgeryDate, date)}`}</span>
          </div>
          <div>
            {d.training.map((t) => {
              const pace = formatPace(t.distanceMi, t.durationSeconds);
              return (
                <Link key={`t${t.id}`} to={`/?date=${t.date}`} className="flex items-center gap-3 border-t border-border py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      {getTrainingType(t.type).label}
                      {t.hyrox && <span className="ml-2 pill py-0.5">HYROX</span>}
                    </p>
                    {t.distanceMi && (
                      <p className="text-sm text-muted-foreground tabular-nums">
                        {t.distanceMi} mi{t.durationSeconds && `, ${formatRunTime(t.durationSeconds)}`}{pace && `, ${pace}`}
                      </p>
                    )}
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {t.exercises?.map((e, i) => (
                        <li key={i}>
                          {e.name} <span className="text-muted-foreground tabular-nums">{keepSetsTogether(setsLabel({ sets: 0, load: { kind: "none" }, setList: liftSets(e) }, e.measure))}</span>
                        </li>
                      ))}
                    </ul>
                    {(t.intervals || t.note) && <p className="text-sm text-muted-foreground">{[t.intervals, t.note].filter(Boolean).join(". ")}</p>}
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              );
            })}
            {d.sessions.map((s) => {
              const entries = logs.entries.filter((e) => e.sessionId === s.id);
              const sets = entries.reduce((n, e) => n + (e.sets || 0), 0);
              return (
                <Link key={s.id} to={`/?date=${s.date}`} className="flex items-center gap-3 border-t border-border py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      PT · {entries.length} exercise{entries.length === 1 ? "" : "s"}, {sets} sets
                      {s.demo && <span className="ml-2 pill py-0.5">Example</span>}
                    </p>
                    <ul className="mt-1 space-y-0.5 text-sm">
                      {entries.map((e) => (
                        <li key={e.id}>
                          {byId.get(e.exerciseId)?.name ?? "?"}{" "}
                          <span className="text-muted-foreground tabular-nums">{keepSetsTogether(setsLabel(e, byId.get(e.exerciseId)?.measure))}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                </Link>
              );
            })}
            {(d.checkin || d.strength.length > 0) && (
              <Link to={`/checkin?date=${date}`} className="flex items-center gap-3 border-t border-border py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">Check-in</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[
                      d.checkin?.painRest !== undefined && `Rest pain ${d.checkin.painRest}`,
                      d.checkin?.painSleep !== undefined && `Sleep pain ${d.checkin.painSleep}`,
                      d.checkin?.rom?.flexion !== undefined && `Flex ${d.checkin.rom.flexion}°`,
                      d.checkin?.rom?.erSide !== undefined && `ER ${d.checkin.rom.erSide}°`,
                      d.strength[0] && `Strength ${loadLabel(d.strength[0].repaired)} vs ${loadLabel(d.strength[0].other)}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </Link>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
