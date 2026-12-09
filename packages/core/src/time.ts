/**
 * Calendar time in the business's own time zone.
 *
 * The availability engine works on local dates and minutes since local midnight, which keeps the
 * scheduling rules readable ("after 15:00") and testable. Conversion to and from UTC instants
 * happens at the storage boundary, where the business time zone is known.
 */

/** A calendar date in the business time zone, formatted as YYYY-MM-DD. */
export type LocalDate = string;

/** Minutes since local midnight (0..1440). */
export type Minutes = number;

/** A half-open time range [start, end) within one day. */
export interface Interval {
  start: Minutes;
  end: Minutes;
}

/** 0 = Sunday ... 6 = Saturday, matching Date#getDay(). */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function toUtcDate(date: LocalDate): Date {
  const m = DATE_RE.exec(date);
  if (!m) throw new Error(`Invalid local date: ${date}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function fromUtcDate(d: Date): LocalDate {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

export function makeDate(year: number, month: number, day: number): LocalDate {
  return fromUtcDate(new Date(Date.UTC(year, month - 1, day)));
}

export function addDays(date: LocalDate, days: number): LocalDate {
  const d = toUtcDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUtcDate(d);
}

export function weekdayOf(date: LocalDate): Weekday {
  return toUtcDate(date).getUTCDay() as Weekday;
}

export function dayOfMonth(date: LocalDate): number {
  return toUtcDate(date).getUTCDate();
}

export function monthOf(date: LocalDate): number {
  return toUtcDate(date).getUTCMonth() + 1;
}

/** Whole days from a to b (positive when b is later). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((toUtcDate(b).getTime() - toUtcDate(a).getTime()) / 86_400_000);
}

/** Monday of the week containing the date (Polish weeks start on Monday). */
export function startOfWeek(date: LocalDate): LocalDate {
  const wd = weekdayOf(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

/** "08:00" or "8:00" -> 480 */
export function parseTime(hhmm: string): Minutes {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) throw new Error(`Invalid time: ${hhmm}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59 || (h === 24 && min > 0)) throw new Error(`Invalid time: ${hhmm}`);
  return h * 60 + min;
}

/** 480 -> "8:00" (Polish style, no leading zero on the hour) */
export function formatTime(minutes: Minutes): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}:${String(m).padStart(2, '0')}`;
}

export function interval(start: string, end: string): Interval {
  return { start: parseTime(start), end: parseTime(end) };
}
