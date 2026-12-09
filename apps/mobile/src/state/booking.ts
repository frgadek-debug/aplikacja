/**
 * Entries the owner adds by hand: visits and blocked time. Free times come from the availability
 * engine; overlaps are refused here as the database refuses them (appointments_no_overlap).
 */
import { freeIntervalsForDay, overlaps, type Interval, type LocalDate, type Minutes, type Weekday, type WorkingHours } from '@terminai/core';
import type { AgentService } from '@terminai/agent';
import { HOLIDAYS, toBusy, type Clock } from './scheduling';
import type { BusinessInfo, CalendarEvent } from './types';

/** Start times are offered on the half hour, plus the first minute of each free gap. */
const GRID = 30;
/** What "outside working hours" opens up. */
export const EXTENDED_DAY: Interval = { start: 6 * 60, end: 22 * 60 };
const EXTENDED_HOURS: WorkingHours = Object.fromEntries(([0, 1, 2, 3, 4, 5, 6] as Weekday[]).map((d) => [d, [EXTENDED_DAY]]));
export const WHOLE_DAY: Interval = { start: 0, end: 24 * 60 };

const ceilTo = (m: number, step: number) => Math.ceil(m / step) * step;

/** When a visit of this length can start on a day, earliest first. Past times today are skipped. */
export function startTimes(
  date: LocalDate,
  durationMin: Minutes,
  events: CalendarEvent[],
  business: BusinessInfo,
  clock: Clock,
  outsideHours = false,
): Minutes[] {
  if (date < clock.date) return [];
  const free = freeIntervalsForDay(date, {
    workingHours: outsideHours ? EXTENDED_HOURS : business.workingHours,
    holidays: outsideHours ? [] : HOLIDAYS,
    busy: events.map((e) => toBusy(e, clock)),
    now: clock,
    service: { durationMin, onSite: false },
  });
  const earliest = date === clock.date ? ceilTo(clock.minutes, 15) : 0;
  const times: Minutes[] = [];
  for (const gap of free) {
    const first = Math.max(gap.start, earliest);
    for (let s = first; s + durationMin <= gap.end; s = s === first ? ceilTo(first + 1, GRID) : s + GRID) times.push(s);
  }
  return times;
}

/** Entries that would clash with a new one: anything that blocks time, holds included. */
export function conflicts(events: CalendarEvent[], date: LocalDate, range: Interval, ignoreId?: string): CalendarEvent[] {
  return events.filter((e) => e.id !== ignoreId && e.date === date && !e.transparent && overlaps(e, range));
}

/**
 * A sensible first guess for blocking time: the first free stretch of the working day (after now,
 * if today), up to two hours. Falls back to the next full hour.
 */
export function suggestBlock(date: LocalDate, events: CalendarEvent[], business: BusinessInfo, clock: Clock): Interval {
  const free = freeIntervalsForDay(date, {
    workingHours: business.workingHours,
    busy: events.map((e) => toBusy(e, clock)),
    now: clock,
    service: { durationMin: GRID, onSite: false },
  });
  const earliest = date === clock.date ? ceilTo(clock.minutes, GRID) : 0;
  for (const gap of free) {
    const start = Math.max(ceilTo(gap.start, GRID), earliest);
    if (gap.end - start >= GRID) return { start, end: Math.min(start + 120, gap.end) };
  }
  const start = Math.min(Math.max(earliest, 8 * 60), 21 * 60);
  return { start, end: start + 120 };
}

let seq = 0;
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(seq++).toString(36)}`;

export interface VisitInput {
  date: LocalDate;
  start: Minutes;
  service: AgentService;
  clientName: string;
  phone?: string;
  address?: string;
  /** "tel." in the owner's language, so the detail line stays readable. */
  phoneLabel: string;
}

export function visitEvent(v: VisitInput): CalendarEvent {
  const detail = [v.clientName.trim(), v.phone?.trim() && `${v.phoneLabel} ${v.phone.trim()}`, v.address?.trim()].filter(Boolean).join(', ');
  return {
    id: newId('visit'),
    date: v.date,
    start: v.start,
    end: v.start + v.service.durationMin,
    kind: 'visit',
    title: v.service.name,
    detail,
    place: null,
    tag: v.service.tag,
  };
}

export function blockEvent(date: LocalDate, range: Interval, title: string, detail: string): CalendarEvent {
  return { id: newId('block'), date, start: range.start, end: range.end, kind: 'block', title, detail, place: null };
}
