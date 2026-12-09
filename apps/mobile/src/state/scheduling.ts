/**
 * Glue between the app's calendar and the availability engine in @terminai/core.
 */
import { findSlots, polishPublicHolidays, type BusyBlock, type PlaceId, type Slot, type TravelEstimator } from '@terminai/core';
import { places } from '../data/demo';
import type { BusinessInfo, CalendarEvent, PendingCase, Settings } from './types';

export interface Clock {
  date: string;
  minutes: number;
  epochMs: number;
}

/** Business time zone; every business is in Poland for now (doc 9.1). */
export const BUSINESS_TZ = 'Europe/Warsaw';

/** The wall clock in the business's time zone. */
export function wallClock(now: Date = new Date(), timeZone = BUSINESS_TZ): Clock {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
    return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')), epochMs: now.getTime() };
  } catch {
    // Engines without time zone data: the device's own clock is the best guess.
    const pad = (n: number) => String(n).padStart(2, '0');
    return { date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, minutes: now.getHours() * 60 + now.getMinutes(), epochMs: now.getTime() };
  }
}

const placeById = new Map(places.map((p) => [p.id, p]));

/**
 * Rough city driving time from straight-line distance. Good enough to plan around; a maps
 * provider (doc 9.1: Google Maps Platform or OpenRouteService) replaces it later.
 */
export const estimateTravel: TravelEstimator = (from: PlaceId, to: PlaceId) => {
  if (!from || !to || from === to) return 0;
  const a = placeById.get(from);
  const b = placeById.get(to);
  if (!a || !b) return 30;
  const kmLat = (a.lat - b.lat) * 111;
  const kmLng = (a.lng - b.lng) * 111 * Math.cos((a.lat * Math.PI) / 180);
  const km = Math.hypot(kmLat, kmLng) * 1.35; // streets are not straight lines
  return Math.max(5, Math.round((5 + km * 2.6) / 5) * 5);
};

export function placeLabel(id: PlaceId): string | undefined {
  return id ? placeById.get(id)?.label : undefined;
}

export function toBusy(e: CalendarEvent, clock: Clock): BusyBlock {
  return {
    id: e.id,
    date: e.date,
    start: e.start,
    end: e.end,
    kind: e.kind === 'hold' ? 'hold' : e.kind,
    title: e.title,
    place: e.place,
    transparent: e.transparent,
    tag: e.tag,
    // Demo holds last two days; real ones come from appointments.hold_expires_at.
    holdExpiresAt: e.kind === 'hold' ? clock.epochMs + 2 * 86_400_000 : undefined,
  };
}

/** Public holidays the calendar knows about; no slots are offered on them. */
export const HOLIDAYS = [...polishPublicHolidays(2026), ...polishPublicHolidays(2027)];

/** Slots the AI may offer for a pending case, best first. */
export function slotsForCase(c: PendingCase, events: CalendarEvent[], settings: Settings, clock: Clock, business: BusinessInfo): Slot[] {
  const p = c.proposal;
  const busy = events.filter((e) => e.id !== p.moveEventId).map((e) => toBusy(e, clock));
  return findSlots({
    from: clock.date,
    days: 28,
    now: clock,
    workingHours: business.workingHours,
    holidays: HOLIDAYS,
    busy,
    service: p.service,
    rules: {
      minLeadMin: business.booking.minLeadMin,
      maxDaysAhead: business.booking.maxDaysAhead,
      stepMin: business.booking.stepMin,
      windows: p.inspectionWindows && settings.rules.inspection_windows ? business.booking.windowsByTag.inspection : undefined,
      maxPerDay: p.service.tag === 'inspection' ? 2 : undefined,
    },
    destination: p.destination,
    travel: estimateTravel,
    preferences: p.preferences,
    limit: 5,
    perDay: 1,
  });
}
