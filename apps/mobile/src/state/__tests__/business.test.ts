import { addDays, weekdayOf } from '@terminai/core';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { hoursText } from '../../i18n/format';
import { clientCard } from '../agent';
import { publicStartTimes } from '../booking';
import { useApp } from '../store';

const state = () => useApp.getState();
const conversation = (id: string) => state().conversations.find((c) => c.id === id)!;
const profile = () => state().business.profile;

beforeEach(() => state().resetDemo());

describe('the owner edits the business', () => {
  it('renames the business and moves both signatures with it', () => {
    state().updateProfile({ name: '  Wójcik Glazura ' });
    expect(profile().name).toBe('Wójcik Glazura');
    expect(profile().ownerSignature).toBe('Marek Wójcik, Wójcik Glazura');
    expect(profile().aiSignature).toBe('Asystent AI firmy Wójcik Glazura');
  });

  it('keeps an owner surname that is also the business name', () => {
    useApp.setState((s) => ({ business: { ...s.business, profile: { ...s.business.profile, name: 'Wójcik', ownerSignature: 'Marek Wójcik, Wójcik' } } }));
    state().updateProfile({ name: 'Płytki Wójcik' });
    expect(profile().ownerSignature).toBe('Marek Wójcik, Płytki Wójcik');
  });

  it('ignores a blank name and clears an emptied phone', () => {
    state().updateProfile({ name: '   ', phone: '600 100 200', address: 'Warszawa i okolice' });
    expect(profile().name).toBe('Wójcik Płytki');
    expect(profile().phone).toBe('600 100 200');
    state().updateProfile({ phone: '  ' });
    expect(profile().phone).toBeUndefined();
    expect(profile().address).toBe('Warszawa i okolice');
  });

  it('writes working hours as one line for the AI', () => {
    expect(hoursText(state().business.workingHours)).toBe('pn–pt 8–17, so 8–13');
    expect(hoursText({ 1: [{ start: 480, end: 720 }, { start: 780, end: 1020 }], 3: [{ start: 510, end: 960 }] })).toBe('pn 8–12 i 13–17, śr 8:30–16');
    expect(hoursText({ 6: [{ start: 600, end: 840 }], 0: [{ start: 600, end: 840 }] })).toBe('so–nd 10–14');
    expect(hoursText({})).toBe('');
  });

  it('offers no booking times on a day the owner took off, and tells the AI', () => {
    const times = () => {
      const s = state();
      const days = Array.from({ length: 14 }, (_, i) => addDays(s.clock.date, i + 1)).filter((d) => weekdayOf(d) === 6);
      return days.flatMap((d) => publicStartTimes(d, s.business.profile.services[0]!, s.events, s.business, s.settings, s.clock));
    };
    expect(times().length).toBeGreaterThan(0);
    const { 6: _saturday, ...weekdays } = state().business.workingHours;
    state().setWorkingHours(weekdays);
    expect(profile().hoursText).toBe('pn–pt 8–17');
    expect(times()).toEqual([]);
  });

  it('adds, edits and removes services, but keeps the last one', () => {
    const first = profile().services[0]!;
    state().saveService({ ...first, price: { type: 'fixed', min: 999 } });
    expect(profile().services[0]!.price).toEqual({ type: 'fixed', min: 999 });
    const count = profile().services.length;
    state().saveService({ id: 'new', name: 'Silikonowanie', durationMin: 60, price: { type: 'from', min: 150 }, onSite: true });
    expect(profile().services).toHaveLength(count + 1);
    for (const s of profile().services.slice(1)) state().removeService(s.id);
    expect(profile().services.map((s) => s.id)).toEqual([first.id]);
    state().removeService(first.id);
    expect(profile().services).toHaveLength(1);
  });

  it('replaces the AI knowledge base', () => {
    state().setFaq([{ question: 'Czy wystawiacie fakturę?', answer: 'Tak, fakturę VAT.' }]);
    expect(profile().faq).toEqual([{ question: 'Czy wystawiacie fakturę?', answer: 'Tak, fakturę VAT.' }]);
  });
});

describe('what the AI knows about a client', () => {
  it('passes the owner note to the agent and drops an empty one', () => {
    expect(clientCard(conversation('tk')).notesForAi).toContain('krótkie wiadomości');
    state().setClientNote('jw', '  Płaci przelewem, prosi o fakturę.  ');
    expect(clientCard(conversation('jw')).notesForAi).toBe('Płaci przelewem, prosi o fakturę.');
    state().setClientNote('jw', '   ');
    expect(conversation('jw').aiNote).toBeUndefined();
  });

  it('marks a contact private: the AI drops the case and stays quiet, and the owner can undo it', () => {
    expect(state().cases.some((c) => c.conversationId === 'jw')).toBe(true);
    state().setPrivate('jw', true);
    const v = conversation('jw');
    expect(v.status).toBe('skipped');
    expect(v.clientNote).toBe('Kontakt prywatny');
    expect(clientCard(v)).toMatchObject({ status: 'private', groups: ['family'] });
    expect(state().cases.some((c) => c.conversationId === 'jw')).toBe(false);

    expect(state().undo()).toBe(true);
    expect(conversation('jw').intent).toBe('quote_request');
    expect(state().cases.some((c) => c.conversationId === 'jw')).toBe(true);
  });

  it('turns a private contact back into a client with what it was before', () => {
    const before = conversation('an');
    state().setPrivate('an', true);
    state().setPrivate('an', false);
    expect(conversation('an')).toMatchObject({ status: before.status, intent: before.intent, aiDid: before.aiDid, clientNote: before.clientNote });
    expect(conversation('an').beforePrivate).toBeUndefined();

    // Private from the start (the demo's "Mama"): it becomes a new client waiting for the owner.
    state().setPrivate('mm', false);
    expect(conversation('mm')).toMatchObject({ status: 'needs_owner', intent: 'booking', clientNote: 'Nowy klient' });
  });
});
