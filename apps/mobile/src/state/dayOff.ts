/**
 * "Wypadło mi" (doc 7.1, item 3): the owner cannot work on a day. Each client of that day gets an
 * apology and two new times from the availability engine; the owner checks and sends it all at once.
 */
import { addDays, findSlots, weekdayOf, type LocalDate, type Slot } from '@terminai/core';
import i18n from '../i18n';
import { atSlot, slotPhrase } from '../i18n/format';
import { estimateTravel, HOLIDAYS, toBusy, type Clock } from './scheduling';
import type { BusinessInfo, CalendarEvent, Settings } from './types';

export interface DayOffItem {
  event: CalendarEvent;
  /** New times offered to the client, held in the calendar until they answer. */
  slots: Slot[];
  text: string;
}

/** The entries a day off affects: the day's client visits and jobs that are not over yet. */
export function affectedBy(date: LocalDate, events: CalendarEvent[], clock: Clock): CalendarEvent[] {
  return events
    .filter((e) => e.date === date && !!e.client && (e.kind === 'visit' || e.kind === 'job') && (date !== clock.date || e.end > clock.minutes))
    .sort((a, b) => a.start - b.start);
}

/** The blocked time that marks the day off: the day's working hours, or the affected entries when the day is outside them. */
export function dayOffBlock(date: LocalDate, affected: CalendarEvent[], business: BusinessInfo): CalendarEvent {
  const hours = business.workingHours[weekdayOf(date)] ?? [];
  const start = Math.min(...hours.map((h) => h.start), ...affected.map((e) => e.start));
  const end = Math.max(...hours.map((h) => h.end), ...affected.map((e) => e.end));
  return { id: `off-${date}`, date, start, end, kind: 'block', title: i18n.t('dayOff.blockTitle'), detail: i18n.t('dayOff.blockDetail'), place: null };
}

export function planDayOff(date: LocalDate, events: CalendarEvent[], business: BusinessInfo, settings: Settings, clock: Clock): DayOffItem[] {
  const affected = affectedBy(date, events, clock);
  if (!affected.length) return [];
  const ids = new Set(affected.map((e) => e.id));
  // Times offered to one client are held, so the next client gets different ones.
  let working = [...events.filter((e) => !ids.has(e.id)), dayOffBlock(date, affected, business)];
  return affected.map((e) => {
    const inspection = e.tag === 'inspection';
    const slots = findSlots({
      from: clock.date,
      days: 28,
      now: clock,
      workingHours: business.workingHours,
      holidays: HOLIDAYS,
      busy: working.map((x) => toBusy(x, clock)),
      service: { durationMin: e.end - e.start, onSite: !!e.place, tag: e.tag },
      rules: {
        minLeadMin: business.booking.minLeadMin,
        maxDaysAhead: business.booking.maxDaysAhead,
        stepMin: business.booking.stepMin,
        windows: inspection && settings.rules.inspection_windows ? business.booking.windowsByTag.inspection : undefined,
        maxPerDay: inspection ? 2 : undefined,
      },
      destination: e.place,
      travel: estimateTravel,
      preferences: { notBefore: addDays(date, 1) },
      limit: 2,
      perDay: 1,
    }).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start); // the two best, offered in calendar order
    working = [...working, ...slots.map((s, i) => movedHold(e, s, i))];
    return { event: e, slots, text: apology(e, slots) };
  });
}

/** A held new time for a moved entry. */
export function movedHold(e: CalendarEvent, s: Slot, i: number): CalendarEvent {
  return { ...e, id: `moved-${e.id}-${i}`, date: s.date, start: s.start, end: s.end, kind: 'hold', holdNote: 'moved', reminder: undefined };
}

function apology(e: CalendarEvent, slots: Slot[]): string {
  const t = i18n.t.bind(i18n);
  const head = t('dayOff.apology', { title: e.title, when: atSlot(e.date, e.start) });
  const offer =
    slots.length >= 2
      ? t('dayOff.offerTwo', { first: slotPhrase(slots[0]!.date, slots[0]!.start), second: slotPhrase(slots[1]!.date, slots[1]!.start) })
      : slots.length === 1
        ? t('dayOff.offerOne', { first: slotPhrase(slots[0]!.date, slots[0]!.start) })
        : t('dayOff.offerNone');
  return `${head} ${offer}`;
}
