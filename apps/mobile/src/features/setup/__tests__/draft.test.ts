import { interval, parseTime } from '@terminai/core';
import { TEMPLATES } from '@terminai/templates';
import { describe, expect, it } from 'vitest';
import { canNudge, emptyDraft, groupRange, nudge, setGroupRange, signatureFor, stepProblem, toggleDay, toggleService, toSetup, WEEKEND, withIndustry, WORKWEEK } from '../draft';

const beauty = () => withIndustry({ ...emptyDraft(), businessName: ' Studio Ola ', ownerName: 'Ola' }, 'beauty');

describe('picking an industry', () => {
  it('loads the template hours and every service, keeping what was typed', () => {
    const d = beauty();
    expect(d.serviceIds).toEqual(TEMPLATES.beauty.services.map((s) => s.id));
    expect(d.hours[1]).toEqual([interval('10:00', '18:00')]);
    expect(d.hours[0]).toBeUndefined();
    expect(d.businessName).toBe(' Studio Ola ');
  });

  it('keeps the owner’s edits when the same industry is tapped again', () => {
    const d = toggleService(beauty(), TEMPLATES.beauty.services[0]!.id);
    expect(withIndustry(d, 'beauty')).toBe(d);
    expect(withIndustry(d, 'vet').serviceIds).toHaveLength(TEMPLATES.vet.services.length);
  });
});

describe('working hours', () => {
  it('shows the most common range of a group', () => {
    // Beauty: Monday 10–18, Tuesday to Friday 9–19.
    expect(groupRange(beauty().hours, WORKWEEK)).toEqual(interval('09:00', '19:00'));
    expect(groupRange(beauty().hours, WEEKEND)).toEqual(interval('09:00', '15:00'));
    expect(groupRange({}, WEEKEND)).toBeNull();
  });

  it('sets a range on the working days of a group only', () => {
    const hours = setGroupRange(toggleDay(beauty().hours, 3), WORKWEEK, interval('08:00', '16:00'));
    expect(hours[1]).toEqual([interval('08:00', '16:00')]);
    expect(hours[3]).toBeUndefined();
    expect(hours[6]).toEqual([interval('09:00', '15:00')]);
  });

  it('gives a day switched on the range of its group, or of the week', () => {
    const d = beauty();
    const off = toggleDay(d.hours, 2);
    expect(off[2]).toBeUndefined();
    expect(toggleDay(off, 2)[2]).toEqual([interval('09:00', '19:00')]);
    const general = withIndustry(emptyDraft(), 'general').hours; // Monday to Friday only
    expect(toggleDay(general, 6)[6]).toEqual([interval('09:00', '17:00')]);
    expect(toggleDay({}, 0)[0]).toEqual([interval('09:00', '17:00')]);
  });

  it('moves times by half an hour within sensible bounds', () => {
    const r = interval('08:00', '09:00');
    expect(nudge(r, 'start', -1)).toEqual(interval('07:30', '09:00'));
    expect(nudge(r, 'start', 1)).toBe(r); // would be shorter than an hour
    expect(canNudge(r, 'end', -1)).toBe(false);
    expect(nudge(interval('05:00', '12:00'), 'start', -1).start).toBe(parseTime('05:00'));
    expect(canNudge(interval('09:00', '23:00'), 'end', 1)).toBe(false);
  });
});

describe('step checks', () => {
  it('asks for both names, a working day and a service', () => {
    const d = beauty();
    expect(stepProblem('business', d)).toBeNull();
    expect(stepProblem('business', { ...d, ownerName: ' ' })).toBe('setup.nameMissing');
    expect(stepProblem('hours', { ...d, hours: {} })).toBe('setup.noDays');
    expect(stepProblem('services', { ...d, serviceIds: [] })).toBe('setup.noServices');
    expect(stepProblem('hours', d)).toBeNull();
  });
});

describe('finishing setup', () => {
  it('builds the business from the template and the answers', () => {
    const first = TEMPLATES.beauty.services[0]!.id;
    const d = { ...toggleService(beauty(), first), phone: '  ', autonomy: 0 as const };
    const setup = toSetup(d);
    expect(setup.profile.name).toBe('Studio Ola');
    expect(setup.profile.aiSignature).toBe('Asystent AI salonu Studio Ola');
    expect(setup.profile.ownerSignature).toBe('Ola, Studio Ola');
    expect(setup.profile.phone).toBeUndefined();
    expect(setup.profile.services.map((s) => s.id)).not.toContain(first);
    expect(setup.workingHours).toEqual(d.hours);
  });

  it('needs an industry', () => {
    expect(() => toSetup(emptyDraft())).toThrow();
  });

  it('previews the signature while the name is still empty', () => {
    expect(signatureFor('trades', '', 'Nowak Remonty')).toBe('Asystent AI firmy Nowak Remonty');
    expect(signatureFor('vet', 'Łapa ', 'x')).toBe('Asystent AI lecznicy Łapa');
  });
});
