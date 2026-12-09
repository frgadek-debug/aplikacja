import { describe, expect, it } from 'vitest';
import { findSlots, freeIntervalsForDay, type AvailabilityQuery, type BusyBlock, type WorkingHours } from './availability';
import { formatTime, interval, parseTime } from './time';

// Tuesday 8 Dec 2026, 7:41 — the reference morning used throughout the prototype.
const NOW = { date: '2026-12-08', minutes: parseTime('07:41'), epochMs: Date.UTC(2026, 11, 8, 6, 41) };

const weekdays8to17 = interval('08:00', '17:00');
const WORK: WorkingHours = { 1: [weekdays8to17], 2: [weekdays8to17], 3: [weekdays8to17], 4: [weekdays8to17], 5: [weekdays8to17], 6: [interval('08:00', '13:00')] };

const block = (id: string, date: string, s: string, e: string, extra: Partial<BusyBlock> = {}): BusyBlock => ({
  id, date, start: parseTime(s), end: parseTime(e), kind: 'job', title: id, ...extra,
});

const base = (over: Partial<AvailabilityQuery> = {}): AvailabilityQuery => ({
  from: NOW.date,
  days: 7,
  now: NOW,
  workingHours: WORK,
  busy: [],
  service: { durationMin: 30, onSite: true },
  rules: { minLeadMin: 120, maxDaysAhead: 60, stepMin: 15 },
  ...over,
});

const fmt = (s: { date: string; start: number; end: number }) => `${s.date} ${formatTime(s.start)}-${formatTime(s.end)}`;

describe('freeIntervalsForDay', () => {
  it('subtracts busy blocks with their buffers', () => {
    const free = freeIntervalsForDay('2026-12-09', base({ busy: [block('a', '2026-12-09', '10:00', '12:00', { bufferAfter: 30 })] }));
    expect(free).toEqual([interval('08:00', '10:00'), interval('12:30', '17:00')]);
  });

  it('ignores expired holds but respects active ones', () => {
    const active = block('h1', '2026-12-09', '09:00', '10:00', { kind: 'hold', holdExpiresAt: NOW.epochMs + 1000 });
    const expired = block('h2', '2026-12-09', '13:00', '14:00', { kind: 'hold', holdExpiresAt: NOW.epochMs - 1000 });
    const free = freeIntervalsForDay('2026-12-09', base({ busy: [active, expired] }));
    expect(free).toEqual([interval('08:00', '09:00'), interval('10:00', '17:00')]);
  });

  it('returns nothing on holidays and days off', () => {
    expect(freeIntervalsForDay('2026-12-24', base({ holidays: ['2026-12-24'] }))).toEqual([]);
    expect(freeIntervalsForDay('2026-12-13', base())).toEqual([]); // Sunday
  });

  it('does not block time for transparent blocks', () => {
    const drying = block('dry', '2026-12-09', '08:00', '15:00', { transparent: true });
    expect(freeIntervalsForDay('2026-12-09', base({ busy: [drying] }))).toEqual([weekdays8to17]);
  });
});

describe('findSlots', () => {
  it('never offers a slot that overlaps busy time', () => {
    const busy = [block('a', '2026-12-09', '08:00', '16:30'), block('b', '2026-12-10', '08:00', '17:00')];
    const slots = findSlots(base({ busy, service: { durationMin: 60, onSite: false }, limit: 20, perDay: 5 }));
    for (const s of slots) {
      for (const b of busy) if (b.date === s.date) expect(s.start >= b.end || s.end <= b.start).toBe(true);
    }
    expect(slots.some((s) => s.date === '2026-12-10')).toBe(false);
  });

  it('respects minimum lead time today', () => {
    const slots = findSlots(base({ days: 1, service: { durationMin: 30, onSite: false } }));
    // 7:41 + 2h = 9:41 -> aligned to 9:45
    expect(slots[0] && fmt(slots[0])).toBe('2026-12-08 9:45-10:15');
  });

  it('respects max days ahead', () => {
    const slots = findSlots(base({ days: 14, rules: { minLeadMin: 0, maxDaysAhead: 2, stepMin: 15 }, limit: 50, perDay: 5 }));
    expect(slots.every((s) => s.date <= '2026-12-10')).toBe(true);
  });

  it('adds travel time after an on-site job and reports it', () => {
    const busy = [block('Kuchnia Lisów', '2026-12-10', '08:00', '15:00', { place: 'grojecka' })];
    const travel = (a: string | null, b: string | null) => (a === 'grojecka' && b === 'ochota' ? 12 : 30);
    const slots = findSlots(base({ from: '2026-12-10', days: 1, busy, destination: 'ochota', travel }));
    expect(slots[0] && fmt(slots[0])).toBe('2026-12-10 15:15-15:45');
    expect(slots[0]?.context).toEqual({ kind: 'after', title: 'Kuchnia Lisów', travelMin: 12 });
  });

  it('keeps travel time free before the next job', () => {
    const busy = [block('next', '2026-12-09', '09:00', '17:00', { place: 'far' })];
    const slots = findSlots(base({ from: '2026-12-09', days: 1, busy, destination: 'here', travel: () => 40 }));
    expect(slots).toEqual([]); // 8:00 + 30 min visit + 40 min drive does not fit before 9:00
  });

  it('only offers slots inside the allowed windows', () => {
    // Inspections: weekdays after 15:00, Saturday morning.
    const after3 = interval('15:00', '17:00');
    const windows: WorkingHours = { 1: [after3], 2: [after3], 3: [after3], 4: [after3], 5: [after3], 6: [interval('08:00', '12:00')] };
    const slots = findSlots(base({ rules: { minLeadMin: 120, maxDaysAhead: 60, stepMin: 15, windows }, limit: 20, perDay: 3 }));
    expect(slots.length).toBeGreaterThan(0);
    for (const s of slots) {
      const sat = s.date === '2026-12-12';
      expect(sat ? s.end <= parseTime('12:00') : s.start >= parseTime('15:00')).toBe(true);
    }
  });

  it('enforces a daily limit per service tag', () => {
    const busy = [block('i1', '2026-12-09', '15:00', '15:30', { tag: 'inspection' }), block('i2', '2026-12-09', '16:00', '16:30', { tag: 'inspection' })];
    const slots = findSlots(base({ busy, service: { durationMin: 30, onSite: false, tag: 'inspection' }, rules: { minLeadMin: 0, maxDaysAhead: 60, stepMin: 15, maxPerDay: 2 }, limit: 50, perDay: 5 }));
    expect(slots.some((s) => s.date === '2026-12-09')).toBe(false);
  });

  it('prefers slots that match client preferences', () => {
    const slots = findSlots(base({ preferences: { weekdays: [6] } }));
    expect(slots[0]?.date).toBe('2026-12-12');
  });

  it('marks slots during transparent blocks', () => {
    const busy = [block('Schnięcie', '2026-12-09', '08:00', '17:00', { transparent: true })];
    const slots = findSlots(base({ from: '2026-12-09', days: 1, busy }));
    expect(slots[0]?.context).toEqual({ kind: 'while', title: 'Schnięcie' });
  });

  it('marks fully free days', () => {
    const slots = findSlots(base({ from: '2026-12-09', days: 1 }));
    expect(slots[0]?.context).toEqual({ kind: 'free_day' });
  });

  it('returns at most one slot per free gap', () => {
    const slots = findSlots(base({ from: '2026-12-09', days: 1, limit: 10, perDay: 10 }));
    expect(slots).toHaveLength(1);
  });
});
