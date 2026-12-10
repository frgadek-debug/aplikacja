import { formatTime, overlaps } from '@terminai/core';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { emptyDraft, toSetup, withIndustry } from '../../features/setup/draft';
import { briefing, greeting, ownerFirstName } from '../briefing';
import { planDayOff } from '../dayOff';
import { reminderText, thanksText, unconfirmed, upcomingMessages } from '../reminders';
import { weekSavings } from '../stats';
import { draftText, useApp } from '../store';

const state = () => useApp.getState();
const event = (id: string) => state().events.find((e) => e.id === id)!;
const conversation = (id: string) => state().conversations.find((c) => c.id === id)!;
const brief = () => {
  const s = state();
  return briefing({ waiting: s.cases.length + s.requests.length, events: s.events, conversations: s.conversations, clock: s.clock, demo: s.business.demo });
};

beforeEach(() => state().resetDemo());

describe('reminders and confirmations', () => {
  it('plans reminders for unconfirmed entries and thank-you notes after visits and finished jobs', () => {
    const s = state();
    const planned = upcomingMessages(s.events, s.settings.reminders, s.clock).map((m) => `${m.kind} ${m.clientName} ${m.at.date} ${formatTime(m.at.minutes)}`);
    expect(planned).toEqual([
      'thanks Barbara Kowalska 2026-12-09 13:00', // an hour after the last day of the bathroom job
      'day_before Tomasz Kamiński 2026-12-10 8:00',
      'thanks Piotr Lis 2026-12-10 16:00',
    ]);
    // Anna Nowak already got her reminder, and an inspection gets no thank-you (the quote follows it).
    expect(planned.some((p) => p.includes('Anna Nowak'))).toBe(false);
  });

  it('adds the second reminder only for clients who have not confirmed', () => {
    useApp.setState((s) => ({ settings: { ...s.settings, reminders: { ...s.settings.reminders, twoHours: true } } }));
    const s = state();
    const second = upcomingMessages(s.events, s.settings.reminders, s.clock).filter((m) => m.kind === 'two_hours');
    expect(second.map((m) => m.clientName)).toEqual(['Anna Nowak', 'Tomasz Kamiński']); // Piotr Lis confirmed
  });

  it('lists entries whose client has not confirmed', () => {
    expect(unconfirmed(state().events, state().clock).map((e) => e.id)).toEqual(['e3']);
  });

  it('composes the texts in code, signed by the AI', () => {
    const s = state();
    const text = reminderText(event('e3'), s.business);
    expect(text).toContain('Oględziny kuchni, wtorek 8 grudnia o 15:00, ul. Polna 2');
    expect(text).toContain('TAK');
    expect(text.endsWith(s.business.profile.aiSignature)).toBe(true);
    expect(reminderText(event('e3'), s.business, true)).toContain('upewniamy się');
    expect(thanksText(s.business, 'g.page/r/x')).toContain('g.page/r/x');
    expect(thanksText(s.business, ' ')).not.toContain('opinia');
  });

  it('sends the second reminder on request and can take it back', () => {
    const before = conversation('an').messages.length;
    state().remindAgain('e3');
    expect(event('e3').reminder).toBe('resent');
    expect(conversation('an').messages).toHaveLength(before + 1);
    expect(conversation('an').messages.at(-1)).toMatchObject({ author: 'ai' });
    expect(unconfirmed(state().events, state().clock)).toHaveLength(1); // still waiting for an answer
    state().undo();
    expect(event('e3').reminder).toBe('sent');
    expect(conversation('an').messages).toHaveLength(before);
  });

  it('counts a confirmation the owner got by phone', () => {
    state().markConfirmed('e3');
    expect(unconfirmed(state().events, state().clock)).toEqual([]);
  });
});

describe('the morning briefing', () => {
  it('greets the owner by name', () => {
    expect(ownerFirstName(state().business)).toBe('Marek');
    expect(greeting(state().business, state().clock)).toBe('Dzień dobry, Marek');
    expect(greeting(state().business, { ...state().clock, minutes: 19 * 60 })).toBe('Dobry wieczór, Marek');
  });

  it('sums up the queue, the rest of the day and who has not confirmed', () => {
    expect(brief()).toBe(
      '3 sprawy czekają na twoją decyzję. Dziś: Fugowanie łazienki o 8:00, potem Oględziny kuchni o 15:00. Bez potwierdzenia: Anna Nowak (dziś 15:00).',
    );
  });

  it('says what the AI did when nobody is unconfirmed, and what is still running', () => {
    state().markConfirmed('e3');
    useApp.setState((s) => ({ clock: { ...s.clock, minutes: 9 * 60 } }));
    expect(brief()).toContain('Fugowanie łazienki do 14:00');
    expect(brief()).toContain('W nocy AI odpisało na 3 wiadomości.');
  });
});

describe('a day off', () => {
  it('offers each client of the day two new times, all different and outside that day', () => {
    const s = state();
    const plan = planDayOff('2026-12-08', s.events, s.business, s.settings, s.clock);
    expect(plan.map((p) => p.event.id)).toEqual(['e2', 'e3']);
    const all = plan.flatMap((p) => p.slots);
    expect(all).toHaveLength(4);
    for (const slot of all) expect(slot.date > '2026-12-08').toBe(true);
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) if (all[i]!.date === all[j]!.date) expect(overlaps(all[i]!, all[j]!)).toBe(false);
    // The inspection keeps its windows: weekdays after 15:00 or Saturday morning.
    for (const slot of plan[1]!.slots) {
      const saturday = new Date(`${slot.date}T12:00:00Z`).getUTCDay() === 6;
      expect(saturday ? slot.end <= 12 * 60 : slot.start >= 15 * 60).toBe(true);
    }
    expect(plan[0]!.text).toContain('muszę odwołać termin we wtorek 8 grudnia o 8:00 (Fugowanie łazienki)');
    expect(plan[0]!.text).toContain('albo');
  });

  it('clears the day, holds the new times, messages every client and can be undone', () => {
    expect(state().takeDayOff('2026-12-08')).toBe(2);
    const s = state();
    const today = s.events.filter((e) => e.date === '2026-12-08');
    expect(today.map((e) => e.kind)).toEqual(['block']);
    const holds = s.events.filter((e) => e.holdNote === 'moved');
    expect(holds).toHaveLength(4);
    // Barbara Kowalska had no conversation yet, so one is started; Anna Nowak's continues.
    const started = conversation('off-e2');
    expect(started).toMatchObject({ clientName: 'Barbara Kowalska', channel: 'sms', status: 'owner_replied' });
    expect(holds.filter((h) => h.client?.name === 'Barbara Kowalska').every((h) => h.client?.conversationId === 'off-e2')).toBe(true);
    expect(conversation('an').messages.at(-1)!.text).toContain('Oględziny kuchni');
    expect(s.jobs.find((j) => j.id === 'kowalscy')!.days).not.toContain('2026-12-08');
    expect(state().takeDayOff('2026-12-08')).toBe(0); // nothing left to move
    state().undo();
    expect(event('e2').date).toBe('2026-12-08');
    expect(state().events.some((e) => e.holdNote === 'moved')).toBe(false);
  });
});

describe('owner settings', () => {
  it('starts a new business with reminders on and a few ready answers', () => {
    state().startOwnBusiness(toSetup(withIndustry({ ...emptyDraft(), businessName: 'Studio Ola', ownerName: 'Ola Lis' }, 'beauty')), 1);
    const s = state();
    expect(s.settings.reminders).toMatchObject({ dayBefore: true, twoHours: false, afterVisit: true, reviewLink: '' });
    expect(s.settings.quickReplies).toHaveLength(3);
    expect(greeting(s.business, { ...s.clock, minutes: 9 * 60 })).toBe('Dzień dobry, Ola');
    state().setQuickReplies(['Zaraz oddzwonię.']);
    expect(state().settings.quickReplies).toEqual(['Zaraz oddzwonię.']);
  });

  it('estimates the time saved this week', () => {
    expect(weekSavings(state().conversations, true)).toMatchObject({ replied: 23, booked: 6, minutes: 23 * 4 + 6 * 6 });
    expect(weekSavings([], false).minutes).toBe(0);
  });

  it('puts the right preposition before the day in replies', () => {
    const c = state().cases.find((x) => x.id === 'jw')!;
    expect(draftText(c, { date: '2026-12-08', start: 16 * 60, end: 16 * 60 + 30, score: 0, context: [] } as never)).toContain('na oględziny we wtorek 8 grudnia o 16:00');
    expect(draftText(c, { date: '2026-12-10', start: 16 * 60, end: 16 * 60 + 30, score: 0, context: [] } as never)).toContain('na oględziny w czwartek 10 grudnia');
  });
});
