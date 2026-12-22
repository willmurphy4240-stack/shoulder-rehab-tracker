import { ChevronRight } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import { Card, Empty, PageHeader } from "@/components/app/ui";
import { useAllLogs } from "@/hooks";
import { formatDate, postOpDay } from "@/lib/dates";
import { keepSetsTogether, loadLabel, setsLabel } from "@/lib/stats";
import type { Settings } from "@/lib/types";

export function History({ settings }: { settings: Settings }) {
  const logs = useAllLogs();

  const days = useMemo(() => {
    if (!logs) return [];
    const byDate = new Map<string, { sessions: typeof logs.sessions; checkin?: (typeof logs.checkins)[number]; strength: typeof logs.strength }>();
    const get = (d: string) => {
      if (!byDate.has(d)) byDate.set(d, { sessions: [], strength: [] });
      return byDate.get(d)!;
    };
    for (const s of logs.sessions) get(s.date).sessions.push(s);
    for (const c of logs.checkins) get(c.date).checkin = c;
    for (const st of logs.strength) get(st.date).strength.push(st);
    return [...byDate.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [logs]);

  if (!logs) return null;
  const byId = new Map(logs.exercises.map((e) => [e.id, e]));

  return (
    <div className="space-y-3">
      <PageHeader title="History" subtitle="Tap a day's session to change it." />
      {days.length === 0 && <Empty>Nothing logged yet.</Empty>}
      {days.map(([date, d]) => (
        <Card key={date} label={formatDate(date, true)}>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">{formatDate(date, true)}</h2>
            <span className="text-xs text-muted-foreground tabular-nums">Day {postOpDay(settings.surgeryDate, date)}</span>
          </div>
          <div>
            {d.sessions.map((s) => {
              const entries = logs.entries.filter((e) => e.sessionId === s.id);
              const sets = entries.reduce((n, e) => n + (e.sets || 0), 0);
              return (
                <Link key={s.id} to={`/?date=${s.date}&s=${s.id}`} className="flex items-center gap-3 border-t border-border py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">
                      Session · {entries.length} exercise{entries.length === 1 ? "" : "s"}, {sets} sets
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
