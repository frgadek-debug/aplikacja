import { addDays, formatTime, interval, parseTime, weekdayOf } from '@terminai/core';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { emptyDraft, toSetup, withIndustry } from '../../features/setup/draft';
import { blockEvent, conflicts, startTimes, suggestBlock, visitEvent, WHOLE_DAY } from '../booking';
import { useApp } from '../store';

const state = () => useApp.getState();
const times = (list: number[]) => list.map(formatTime);

beforeEach(() => state().resetDemo());

describe('start times for a visit added by hand', () => {
  it('skips busy time and the past, offering half hours and the start of each gap', () => {
    const s = state();
    // Demo Tuesday 7:41: bathroom job until 14:00, inspection at Polna 15:00–15:45, work ends 17:00.
    const list = times(startTimes(s.clock.date, 45, s.events, s.business, s.clock));
    expect(list[0]).not.toBe('7:30');
    expect(list).not.toContain('15:00');
    expect(list).toContain('15:45');
    expect(list).toContain('16:00');
    expect(list.at(-1)).toBe('16:00'); // 16:30 + 45 min would run past 17:00
  });

  it('offers nothing on a day off unless the owner opens the extended day', () => {
    const s = state();
    const sunday = '2026-12-13';
    expect(startTimes(sunday, 60, s.events, s.business, s.clock)).toEqual([]);
    const extended = startTimes(sunday, 60, s.events, s.business, s.clock, true);
    expect(formatTime(extended[0]!)).toBe('6:00');
    expect(formatTime(extended.at(-1)!)).toBe('21:00');
  });

  it('offers nothing in the past', () => {
    const s = state();
    expect(startTimes('2026-12-07', 30, s.events, s.business, s.clock)).toEqual([]);
  });
});

describe('suggested time to block', () => {
  it('starts in the first free stretch, after now, and never clashes', () => {
    const s = state();
    for (let i = 0; i < 7; i++) {
      const day = addDays(s.clock.date, i);
      const r = suggestBlock(day, s.events, s.business, s.clock);
      if (i === 0) expect(r.start).toBeGreaterThanOrEqual(s.clock.minutes);
      const working = s.business.workingHours[weekdayOf(day)]?.length;
      if (working) expect(conflicts(s.events, day, r)).toEqual([]);
    }
  });
});

describe('adding entries', () => {
  it('adds a visit with the client in the detail line, and undo takes it back', () => {
    const s = state();
    const service = s.business.profile.services[0]!;
    const visit = visitEvent({ date: '2026-12-10', start: parseTime('16:00'), service, clientName: ' Anna Nowak ', phone: '600 100 200', phoneLabel: 'tel.' });
    expect(visit).toMatchObject({ kind: 'visit', title: service.name, detail: 'Anna Nowak, tel. 600 100 200', end: parseTime('16:00') + service.durationMin });
    expect(state().addEvent(visit)).toEqual([]);
    expect(state().events).toContainEqual(visit);
    expect(state().undo()).toBe(true);
    expect(state().events).not.toContainEqual(visit);
  });

  it('refuses an entry that overlaps a visit or a hold', () => {
    const s = state();
    const busy = s.events.find((e) => e.date === s.clock.date && e.kind !== 'block' && !e.transparent)!;
    const block = blockEvent(busy.date, { start: busy.start + 10, end: busy.end + 60 }, 'Hurtownia', '');
    const before = state().events.length;
    expect(state().addEvent(block).map((e) => e.id)).toContain(busy.id);
    expect(state().events).toHaveLength(before);
  });

  it('blocks a whole day so no slot is offered on it', () => {
    const s = state();
    const day = Array.from({ length: 14 }, (_, i) => addDays(s.clock.date, i)).find(
      (d) => conflicts(s.events, d, WHOLE_DAY).length === 0 && startTimes(d, 45, s.events, s.business, s.clock).length > 0,
    )!;
    expect(day).toBeDefined();
    state().addEvent(blockEvent(day, WHOLE_DAY, 'Urlop', ''));
    expect(startTimes(day, 45, state().events, s.business, s.clock)).toEqual([]);
  });

  it('works for a new business on the wall clock', () => {
    state().startOwnBusiness(toSetup(withIndustry({ ...emptyDraft(), businessName: 'Studio Ola', ownerName: 'Ola' }, 'beauty')), 1);
    const s = state();
    const next = Array.from({ length: 7 }, (_, i) => addDays(s.clock.date, i));
    const open = next.find((d) => startTimes(d, 60, s.events, s.business, s.clock).length > 0);
    expect(open).toBeDefined();
    expect(conflicts(s.events, open!, interval('09:00', '19:00'))).toEqual([]);
  });
});
