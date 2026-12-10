import { addDays, formatTime, weekdayOf } from '@terminai/core';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { emptyDraft, toSetup, withIndustry } from '../../features/setup/draft';
import { publicStartTimes, slugify, startTimes } from '../booking';
import { useApp } from '../store';

const state = () => useApp.getState();

/** A hair salon on the demo's frozen Tuesday 7:41, so dates are stable. */
function salon() {
  state().startOwnBusiness(toSetup(withIndustry({ ...emptyDraft(), businessName: 'Studio Ola', ownerName: 'Ola' }, 'beauty')), 1);
  useApp.setState({ clock: { date: '2026-12-08', minutes: 7 * 60 + 41, epochMs: Date.UTC(2026, 11, 8, 6, 41) } });
}
const service = (id: string) => state().business.profile.services.find((s) => s.id === id)!;
const firstFree = (serviceId: string) => {
  const s = state();
  for (let i = 0; i < 14; i++) {
    const date = addDays(s.clock.date, i);
    const times = publicStartTimes(date, service(serviceId), s.events, s.business, s.settings, s.clock);
    if (times.length) return { date, start: times[0]! };
  }
  throw new Error('no free time');
};

beforeEach(() => {
  state().resetDemo();
  salon();
});

describe('times on the public page', () => {
  it('respect the lead time, working hours and holidays', () => {
    const s = state();
    const cut = service(s.business.profile.services[0]!.id);
    const today = publicStartTimes(s.clock.date, cut, s.events, s.business, s.settings, s.clock);
    const lead = s.business.booking.minLeadMin;
    for (const m of today) expect(m).toBeGreaterThanOrEqual(s.clock.minutes + lead);
    expect(publicStartTimes('2026-12-13', cut, s.events, s.business, s.settings, s.clock)).toEqual([]); // Sunday
    expect(publicStartTimes('2026-12-25', cut, s.events, s.business, s.settings, s.clock)).toEqual([]); // Christmas
    expect(publicStartTimes('2026-12-07', cut, s.events, s.business, s.settings, s.clock)).toEqual([]); // past
  });

  it('keep the inspection windows and daily limit for trades', () => {
    state().resetDemo(); // the demo tiler: inspections after 15:00 or Saturday morning, two a day
    const s = state();
    const inspection = s.business.profile.services.find((x) => x.tag === 'inspection')!;
    let ownerBefore15 = false;
    for (let i = 0; i < 14; i++) {
      const date = addDays(s.clock.date, i);
      if (weekdayOf(date) === 0 || weekdayOf(date) === 6) continue;
      for (const m of publicStartTimes(date, inspection, s.events, s.business, s.settings, s.clock)) expect(m).toBeGreaterThanOrEqual(15 * 60);
      if (startTimes(date, inspection.durationMin, s.events, s.business, s.clock).some((m) => m < 15 * 60)) ownerBefore15 = true;
    }
    expect(ownerBefore15).toBe(true); // the owner himself is not limited by the window
  });
});

describe('a booking request', () => {
  it('holds the time, opens a conversation and waits for the owner', () => {
    const id = state().business.profile.services[0]!.id;
    const { date, start } = firstFree(id);
    expect(state().submitBooking({ serviceId: id, date, start, clientName: 'Ewa Lis', contact: '600 200 300', note: 'Krótko' })).toBe('requested');
    const s = state();
    const req = s.requests[0]!;
    expect(req).toMatchObject({ kind: 'booking', clientName: 'Ewa Lis', date, start });
    expect(s.events.find((e) => e.id === req.eventId)).toMatchObject({ kind: 'hold', holdNote: 'request', date, start });
    const conv = s.conversations.find((c) => c.id === req.conversationId)!;
    expect(conv).toMatchObject({ channel: 'web_form', status: 'needs_owner', intent: 'booking', initials: 'EL' });
    expect(conv.messages[0]!.text).toContain('Uwagi: Krótko');
    // The held time is gone for the next client.
    expect(publicStartTimes(date, service(id), s.events, s.business, s.settings, s.clock)).not.toContain(start);
    expect(state().submitBooking({ serviceId: id, date, start, clientName: 'Jan', contact: 'jan@example.com', note: '' })).toBe('taken');
  });

  it('becomes a visit with a signed confirmation when the owner confirms, and undo takes it back', () => {
    const id = state().business.profile.services[0]!.id;
    const { date, start } = firstFree(id);
    state().submitBooking({ serviceId: id, date, start, clientName: 'Ewa Lis', contact: '600 200 300', note: '' });
    const req = state().requests[0]!;
    state().confirmRequest(req.id);
    const s = state();
    expect(s.requests).toEqual([]);
    expect(s.events.find((e) => e.id === req.eventId)).toMatchObject({ kind: 'visit', holdNote: undefined });
    const conv = s.conversations.find((c) => c.id === req.conversationId)!;
    expect(conv.status).toBe('owner_replied');
    expect(conv.messages.at(-1)!.text).toContain(formatTime(start));
    expect(conv.messages.at(-1)!.text).toContain('Ola, Studio Ola');
    state().undo();
    expect(state().requests).toHaveLength(1);
  });

  it('frees the time when the owner wants another one', () => {
    const id = state().business.profile.services[0]!.id;
    const { date, start } = firstFree(id);
    state().submitBooking({ serviceId: id, date, start, clientName: 'Ewa Lis', contact: '600 200 300', note: '' });
    const req = state().requests[0]!;
    state().releaseRequest(req.id);
    expect(state().events.find((e) => e.id === req.eventId)).toBeUndefined();
    expect(state().conversations.find((c) => c.id === req.conversationId)!.status).toBe('needs_owner');
  });

  it('books straight away when the owner allows it, with the AI signature', () => {
    state().setBookingPage({ instant: true });
    const id = state().business.profile.services[0]!.id;
    const { date, start } = firstFree(id);
    expect(state().submitBooking({ serviceId: id, date, start, clientName: 'Ewa Lis', contact: '600 200 300', note: '' })).toBe('booked');
    const s = state();
    expect(s.requests).toEqual([]);
    expect(s.events.at(-1)).toMatchObject({ kind: 'visit', date, start });
    const conv = s.conversations[0]!;
    expect(conv.status).toBe('ai_replied');
    expect(conv.messages.at(-1)!.text).toContain('Asystent AI salonu Studio Ola');
  });

  it('is refused when the page is off', () => {
    state().setBookingPage({ enabled: false });
    const id = state().business.profile.services[0]!.id;
    expect(state().submitBooking({ serviceId: id, date: '2026-12-09', start: 10 * 60, clientName: 'Ewa', contact: '600200300', note: '' })).toBe('closed');
  });
});

describe('a quote request (trades)', () => {
  it('opens a conversation and is settled once the owner replies', () => {
    state().resetDemo();
    expect(state().submitQuote({ description: 'Łazienka 6 m²', address: 'Ochota', when: 'next_week', clientName: 'Ola Nowak', contact: 'ola@example.com' })).toBe('sent');
    const req = state().requests[0]!;
    expect(req.kind).toBe('quote');
    const conv = state().conversations.find((c) => c.id === req.conversationId)!;
    expect(conv.messages[0]!.text).toContain('Kiedy: w przyszłym tygodniu.');
    state().sendOwnerMessage(conv.id, 'Dzień dobry, mogę przyjechać w czwartek.');
    expect(state().requests).toEqual([]);
  });
});

describe('public link', () => {
  it('turns the name into a plain address', () => {
    expect(slugify('Wójcik Płytki')).toBe('wojcik-plytki');
    expect(slugify('  Łapa & Ogon!  ')).toBe('lapa-ogon');
    expect(slugify('???')).toBe('firma');
  });
});
