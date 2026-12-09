/**
 * Glue between the app's calendar and the availability engine in @terminai/core.
 */
import { findSlots, polishPublicHolidays, type BusyBlock, type PlaceId, type Slot, type TravelEstimator } from '@terminai/core';
import { inspectionWindows, places, workingHours } from '../data/demo';
import type { CalendarEvent, PendingCase, Settings } from './types';

export interface Clock {
  date: string;
  minutes: number;
  epochMs: number;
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

const holidays = [...polishPublicHolidays(2026), ...polishPublicHolidays(2027)];

/** Slots the AI may offer for a pending case, best first. */
export function slotsForCase(c: PendingCase, events: CalendarEvent[], settings: Settings, clock: Clock): Slot[] {
  const p = c.proposal;
  const busy = events.filter((e) => e.id !== p.moveEventId).map((e) => toBusy(e, clock));
  return findSlots({
    from: clock.date,
    days: 28,
    now: clock,
    workingHours,
    holidays,
    busy,
    service: p.service,
    rules: {
      minLeadMin: 120,
      maxDaysAhead: 60,
      stepMin: 15,
      windows: p.inspectionWindows && settings.rules.inspection_windows ? inspectionWindows : undefined,
      maxPerDay: p.service.tag === 'inspection' ? 2 : undefined,
    },
    destination: p.destination,
    travel: estimateTravel,
    preferences: p.preferences,
    limit: 5,
    perDay: 1,
  });
}
