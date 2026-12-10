/**
 * Entries the owner adds by hand: visits and blocked time. Free times come from the availability
 * engine; overlaps are refused here as the database refuses them (appointments_no_overlap).
 */
import { daysBetween, freeIntervalsForDay, overlaps, type Interval, type LocalDate, type Minutes, type Weekday, type WorkingHours } from '@terminai/core';
import type { AgentService } from '@terminai/agent';
import { HOLIDAYS, toBusy, type Clock } from './scheduling';
import type { BusinessInfo, CalendarEvent, Settings } from './types';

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
  return gridTimes(free, date === clock.date ? ceilTo(clock.minutes, 15) : 0, durationMin);
}

/** Half hours inside the free gaps, plus the first minute of each gap. */
function gridTimes(free: Interval[], earliest: Minutes, durationMin: Minutes): Minutes[] {
  const times: Minutes[] = [];
  for (const gap of free) {
    const first = Math.max(gap.start, earliest);
    for (let s = first; s + durationMin <= gap.end; s = s === first ? ceilTo(first + 1, GRID) : s + GRID) times.push(s);
  }
  return times;
}

/**
 * Times a client may pick on the public booking page. Stricter than the owner's own entry: the
 * business's lead time, how far ahead it books, time windows and daily limits for the service's
 * tag (e.g. inspections after 15:00, two a day), and no holidays.
 */
export function publicStartTimes(date: LocalDate, service: AgentService, events: CalendarEvent[], business: BusinessInfo, settings: Settings, clock: Clock): Minutes[] {
  const ahead = daysBetween(clock.date, date);
  if (ahead < 0 || ahead > business.booking.maxDaysAhead) return [];
  const leadEnd = clock.minutes + business.booking.minLeadMin;
  const leadDays = Math.floor(leadEnd / (24 * 60));
  if (ahead < leadDays) return [];
  const tag = service.tag;
  const limit = tag ? business.booking.maxPerDayByTag[tag] : undefined;
  if (limit !== undefined && events.filter((e) => e.date === date && e.tag === tag).length >= limit) return [];
  const windowsOff = tag === 'inspection' && !settings.rules.inspection_windows;
  const windows = tag && !windowsOff ? business.booking.windowsByTag[tag] : undefined;
  const free = freeIntervalsForDay(date, {
    workingHours: business.workingHours,
    holidays: HOLIDAYS,
    busy: events.map((e) => toBusy(e, clock)),
    now: clock,
    service: { durationMin: service.durationMin, onSite: service.onSite },
    rules: { windows },
  });
  const earliest = ahead === leadDays ? ceilTo(leadEnd % (24 * 60), 15) : 0;
  return gridTimes(free, earliest, service.durationMin);
}

/** "Studio Ola" → "studio-ola", for the public link. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'firma';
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
  const detail = [v.clientName.trim(), v.phone?.trim() && [v.phoneLabel, v.phone.trim()].filter(Boolean).join(' '), v.address?.trim()].filter(Boolean).join(', ');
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
