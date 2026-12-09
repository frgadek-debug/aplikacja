import { formatTime } from '@terminai/core';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { slotExplanation, slotNote } from '../../features/cases/slotText';
import { emptyDraft, toSetup, withIndustry } from '../../features/setup/draft';
import { slotsForCase, wallClock } from '../scheduling';
import { draftText, useApp } from '../store';

const state = () => useApp.getState();
const caseById = (id: string) => state().cases.find((c) => c.id === id)!;
const slots = (id: string) => slotsForCase(caseById(id), state().events, state().settings, state().clock, state().business);
const fmt = (s: { date: string; start: number; end: number }) => `${s.date} ${formatTime(s.start)}-${formatTime(s.end)}`;

beforeEach(() => state().resetDemo());

describe('slots offered for the demo cases', () => {
  it('proposes inspections only after 15:00 on weekdays or on Saturday morning', () => {
    const list = slots('jw');
    expect(list.length).toBeGreaterThan(1);
    for (const s of list) {
      const saturday = new Date(`${s.date}T12:00:00Z`).getUTCDay() === 6;
      if (saturday) expect(s.end).toBeLessThanOrEqual(12 * 60);
      else expect(s.start).toBeGreaterThanOrEqual(15 * 60);
    }
  });

  it('accounts for the drive from the previous job', () => {
    const today = slots('jw')[0]!;
    // Inspection at Polna ends 15:45; Polna -> Ochota is a short drive, so the slot starts at 16:00.
    expect(fmt(today)).toBe('2026-12-08 16:00-16:30');
    expect(today.context).toMatchObject({ kind: 'after', title: 'Oględziny kuchni' });
    expect(slotNote(today)).toContain('min od: Oględziny kuchni');
    expect(slotExplanation(today, 15 * 60 + 45)).toContain('15:45');
  });

  it('moves the terrace grouting to next week, in the morning, as the client asked', () => {
    const first = slots('tk')[0]!;
    expect(first.date >= '2026-12-14').toBe(true);
    expect(first.start).toBeLessThan(12 * 60);
    expect(first.end - first.start).toBe(240);
  });

  it('turning off the inspection-window rule allows earlier inspections', () => {
    state().toggleRule('inspection_windows');
    expect(slots('jw').some((s) => s.start < 15 * 60)).toBe(true);
  });
});

describe('approving a case', () => {
  it('sends the reply, puts a hold in the calendar and closes the case', () => {
    const slot = slots('jw')[0]!;
    const text = draftText(caseById('jw'), slot);
    expect(text).toContain('wtorek 8 grudnia o 16:00');
    // Light AI marking on approved drafts is on by default (doc 11.2).
    expect(text).toContain('Asystent AI firmy Wójcik Płytki');
    expect(draftText(caseById('jw'), slot, false)).toContain('Marek Wójcik, Wójcik Płytki');

    state().approveCase('jw', slot);
    expect(state().cases.map((c) => c.id)).toEqual(['tk', 'kz']);
    const conv = state().conversations.find((c) => c.id === 'jw')!;
    expect(conv.status).toBe('owner_replied');
    expect(conv.messages.at(-1)).toMatchObject({ author: 'owner', text });
    expect(state().events.find((e) => e.id === 'hold-jw')).toMatchObject({ kind: 'hold', date: slot.date, start: slot.start });
  });

  it('a new hold blocks that time for the next proposals', () => {
    const slot = slots('jw')[0]!;
    state().approveCase('jw', slot);
    const overlapping = slots('kz').filter((s) => s.date === slot.date && s.start < slot.end && slot.start < s.end);
    expect(overlapping).toEqual([]);
  });

  it('a reschedule moves the existing job instead of adding one', () => {
    const before = state().events.length;
    const slot = slots('tk')[0]!;
    state().approveCase('tk', slot);
    expect(state().events).toHaveLength(before);
    expect(state().events.find((e) => e.id === 'kam')).toMatchObject({ kind: 'hold', holdNote: 'moved', date: slot.date });
  });

  it('can be undone', () => {
    const snapshot = JSON.stringify({ e: state().events, c: state().cases, v: state().conversations });
    state().approveCase('jw', slots('jw')[0]!);
    expect(state().undo()).toBe(true);
    expect(JSON.stringify({ e: state().events, c: state().cases, v: state().conversations })).toBe(snapshot);
    expect(state().undo()).toBe(false);
  });

  it('keeps the owner’s own wording when they edited the draft', () => {
    state().setDraftText('jw', 'Mój tekst');
    expect(draftText(caseById('jw'), slots('jw')[0])).toBe('Mój tekst');
  });
});

describe('settings', () => {
  it('never lets the complaints rule be switched off', () => {
    state().toggleRule('complaints_to_owner');
    expect(state().settings.rules.complaints_to_owner).toBe(true);
  });
});

describe('first launch', () => {
  it('starts a business from setup with nothing in it yet', () => {
    const setup = toSetup(withIndustry({ ...emptyDraft(), businessName: 'Studio Ola', ownerName: 'Ola' }, 'beauty'));
    state().startOwnBusiness(setup, 0);
    const s = state();
    expect(s.phase).toBe('app');
    expect(s.business.demo).toBe(false);
    expect(s.business.profile.name).toBe('Studio Ola');
    expect([s.events, s.jobs, s.conversations, s.cases].every((l) => l.length === 0)).toBe(true);
    expect(s.settings.autonomy).toBe(0);
    expect(s.settings.rules.inspection_windows).toBe(false);
    expect(s.clock.date).not.toBe('2026-12-08'); // runs on the wall clock, not the demo's
  });

  it('turns on inspection windows for trades', () => {
    state().startOwnBusiness(toSetup(withIndustry({ ...emptyDraft(), businessName: 'Nowak', ownerName: 'Jan' }, 'trades')), 1);
    expect(state().settings.rules.inspection_windows).toBe(true);
  });

  it('goes back to the welcome screen with the demo loaded', () => {
    state().restart();
    expect(state().phase).toBe('welcome');
    expect(state().business.demo).toBe(true);
    state().startDemo();
    expect(state().phase).toBe('app');
    expect(state().clock.date).toBe('2026-12-08');
  });
});

describe('wall clock', () => {
  it('reads the time in Poland, in winter and in summer', () => {
    expect(wallClock(new Date('2026-12-09T20:30:00Z'))).toMatchObject({ date: '2026-12-09', minutes: 21 * 60 + 30 });
    expect(wallClock(new Date('2026-07-01T22:30:00Z'))).toMatchObject({ date: '2026-07-02', minutes: 30 });
  });
});
