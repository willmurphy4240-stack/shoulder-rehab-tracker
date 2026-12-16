/**
 * Calendar-date math for the post-op counter.
 *
 * Every date in the app is a plain local calendar date string ("YYYY-MM-DD").
 * We never store timestamps for "which day was this", so daylight saving time
 * and time zones cannot shift a count. "Today" is resolved in America/Chicago.
 */

export type ISODate = string;

export const APP_TIME_ZONE = "America/Chicago";

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

/** Parses "YYYY-MM-DD" into its parts, throwing on anything invalid. */
export function parseISODate(value: ISODate): { y: number; m: number; d: number } {
  const match = ISO_RE.exec(value);
  if (!match) throw new Error(`Invalid date: ${value}`);
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    throw new Error(`Invalid date: ${value}`);
  }
  return { y, m, d };
}

export function isValidISODate(value: string): boolean {
  try {
    parseISODate(value);
    return true;
  } catch {
    return false;
  }
}

/** Day number on a timezone-free axis (days since 1970-01-01). */
function toDayNumber(value: ISODate): number {
  const { y, m, d } = parseISODate(value);
  return Date.UTC(y, m - 1, d) / MS_PER_DAY;
}

function fromDayNumber(n: number): ISODate {
  const dt = new Date(n * MS_PER_DAY);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Whole calendar days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return toDayNumber(to) - toDayNumber(from);
}

export function addDays(date: ISODate, days: number): ISODate {
  return fromDayNumber(toDayNumber(date) + days);
}

/** Today's calendar date in America/Chicago, for the given instant. */
export function todayInAppZone(now: Date = new Date()): ISODate {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Day N post-op, where the surgery date itself is day 0. */
export function postOpDay(surgeryDate: ISODate, date: ISODate): number {
  return daysBetween(surgeryDate, date);
}

/** "Week W, day D": week 0 is days 0-6, week 1 is days 7-13, and so on. */
export function weekAndDay(postOpDayNumber: number): { week: number; day: number } | null {
  if (postOpDayNumber < 0) return null;
  return { week: Math.floor(postOpDayNumber / 7), day: postOpDayNumber % 7 };
}

/** Whole months since surgery (a month counts once the same day-of-month is reached). */
export function monthsPostOp(surgeryDate: ISODate, date: ISODate): number {
  const s = parseISODate(surgeryDate);
  const t = parseISODate(date);
  let months = (t.y - s.y) * 12 + (t.m - s.m);
  if (t.d < s.d) months -= 1;
  return months;
}

/** Monday-based list of dates from `start` to `end`, inclusive. */
export function dateRange(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  const a = toDayNumber(start);
  const b = toDayNumber(end);
  for (let n = a; n <= b; n++) out.push(fromDayNumber(n));
  return out;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Short label like "Mar 4" or "Mar 4, 2026". */
export function formatDate(date: ISODate, withYear = false): string {
  const { y, m, d } = parseISODate(date);
  return withYear ? `${MONTHS[m - 1]} ${d}, ${y}` : `${MONTHS[m - 1]} ${d}`;
}
