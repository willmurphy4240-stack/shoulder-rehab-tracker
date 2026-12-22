import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { db } from "@/lib/db";
import { todayInAppZone, type ISODate } from "@/lib/dates";
import { phaseStatus } from "@/lib/phases";
import { DEFAULT_PLAN } from "@/lib/plan";

/** Today's date in America/Chicago; refreshes when the app is reopened or the clock passes midnight. */
export function useToday(): ISODate {
  const [today, setToday] = useState(() => todayInAppZone());
  useEffect(() => {
    const update = () => setToday(todayInAppZone());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, []);
  return today;
}

/** undefined while loading, null when setup hasn't been done. */
export function useSettings() {
  return useLiveQuery(async () => (await db.settings.get("settings")) ?? null, []);
}

/** The weekly plan: the saved one, or the default until something is changed. */
export function usePlan() {
  return useLiveQuery(async () => (await db.plan.get("plan")) ?? DEFAULT_PLAN, []);
}

export function usePhaseStatus(today: ISODate) {
  return useLiveQuery(async () => {
    const settings = await db.settings.get("settings");
    if (!settings) return null;
    const [phases, clearances] = await Promise.all([db.phases.toArray(), db.clearances.toArray()]);
    return { phases, clearances, status: phaseStatus(phases, clearances, settings.surgeryDate, today) };
  }, [today]);
}

export function useAllLogs() {
  return useLiveQuery(async () => {
    const [exercises, sessions, entries, checkins, strength, milestones] = await Promise.all([
      db.exercises.toArray(),
      db.sessions.toArray(),
      db.entries.toArray(),
      db.checkins.toArray(),
      db.strength.toArray(),
      db.milestones.toArray(),
    ]);
    return { exercises, sessions, entries, checkins, strength, milestones };
  }, []);
}
