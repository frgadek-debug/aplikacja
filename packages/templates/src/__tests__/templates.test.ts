import { DEFAULT_SETTINGS, handleInbound, priceText, ScriptedModel, validateReply, type AgentContext } from '@terminai/agent';
import { findSlots, parseTime, polishPublicHolidays, type Weekday } from '@terminai/core';
import { describe, expect, it } from 'vitest';
import { INDUSTRY_ORDER, setupFromTemplate, TEMPLATES, TemplateSchema, toWorkingHours } from '../index';

const MONDAY = '2027-01-11';
const now = { date: MONDAY, minutes: parseTime('07:00'), epochMs: Date.UTC(2027, 0, 11, 6, 0) };
const setups = INDUSTRY_ORDER.map((id) => [id, setupFromTemplate(TEMPLATES[id], { businessName: 'Firma Testowa', ownerName: 'Ola Nowak' })] as const);

describe('industry templates', () => {
  it('covers the four MVP industries (doc 14, phase 1)', () => {
    expect(INDUSTRY_ORDER).toEqual(['trades', 'beauty', 'vet', 'general']);
  });

  it('rejects a broken template', () => {
    const broken = { ...TEMPLATES.general, services: [{ ...TEMPLATES.general.services[0]!, price: { type: 'range', min: 300, max: 100 } }] };
    expect(TemplateSchema.safeParse(broken).success).toBe(false);
    expect(TemplateSchema.safeParse({ ...TEMPLATES.general, aiSignature: '{{business}}' }).success).toBe(false);
  });

  it('converts opening hours', () => {
    expect(toWorkingHours({ mon: ['08:00-12:00', '13:00-17:00'], sat: ['09:00-13:00'] })).toEqual({
      1: [{ start: 480, end: 720 }, { start: 780, end: 1020 }],
      6: [{ start: 540, end: 780 }],
    });
  });

  it.each(setups)('%s: signatures say AI and on whose behalf, and the AI starts with drafts', (_id, setup) => {
    expect(setup.profile.aiSignature).toMatch(/AI.*Firma Testowa/);
    expect(setup.profile.ownerSignature).toBe('Ola Nowak, Firma Testowa');
    expect(setup.settings.autonomy).toBe(1);
    expect(setup.settings.draftDisclosure).toBe(DEFAULT_SETTINGS.draftDisclosure);
  });

  it.each(setups)('%s: every service can be booked within two weeks', (_id, setup) => {
    for (const s of setup.profile.services) {
      const slots = findSlots({
        from: MONDAY,
        days: 14,
        now,
        workingHours: setup.workingHours,
        holidays: polishPublicHolidays(2027),
        busy: [],
        service: { durationMin: s.durationMin, onSite: s.onSite, tag: s.tag },
        rules: {
          minLeadMin: setup.booking.minLeadMin,
          maxDaysAhead: setup.booking.maxDaysAhead,
          stepMin: setup.booking.stepMin,
          windows: s.tag ? setup.booking.windowsByTag[s.tag] : undefined,
          maxPerDay: s.tag ? setup.booking.maxPerDayByTag[s.tag] : undefined,
        },
        limit: 1,
      });
      expect(slots, s.name).toHaveLength(1);
    }
  });

  it.each(setups)('%s: the AI may quote every price exactly as the price list writes it', (_id, setup) => {
    const reply = setup.profile.services.map((s) => `${s.name}: ${priceText(s)}`).join('. ');
    const issues = validateReply(reply.replace(/ \(nie podawaj kwot\)/g, ''), {
      business: setup.profile,
      client: null,
      channel: 'email',
      intent: 'price_question',
      clientTexts: ['Ile to kosztuje?'],
      offeredSlots: [],
      protectedNames: [],
    });
    expect(issues).toEqual([]);
  });

  it.each(setups)('%s: knowledge base answers pass the validator', (_id, setup) => {
    for (const f of setup.profile.faq) {
      const issues = validateReply(f.answer, {
        business: setup.profile,
        client: null,
        channel: 'email',
        intent: 'info_question',
        clientTexts: [f.question],
        offeredSlots: [],
        protectedNames: [],
      });
      expect(issues, f.answer).toEqual([]);
    }
  });

  it('keeps only the services the owner chose', () => {
    const s = setupFromTemplate(TEMPLATES.trades, { businessName: 'A', ownerName: 'B', serviceIds: ['inspection', 'grout'] });
    expect(s.profile.services.map((x) => x.id)).toEqual(['inspection', 'grout']);
  });
});

describe('emergencies and health topics per industry', () => {
  function ctx(id: keyof typeof TEMPLATES): AgentContext {
    const setup = setupFromTemplate(TEMPLATES[id], { businessName: 'Lecznica Łapa', ownerName: 'Ewa', phone: '600 700 800' });
    return {
      business: { ...setup.profile, emergencyInstruction: 'dzwoń pod 600 700 800 (całą dobę).' },
      settings: { ...setup.settings, autonomy: 3, quietHours: undefined },
      client: { id: 'c', name: 'Jan Kos', status: 'client', groups: [], visits: 10, upcoming: [] },
      history: [],
      calendar: { workingHours: setup.workingHours, holidays: [], busy: [], stepMin: 15, maxDaysAhead: 30 },
      aiMessagesLastHour: 0,
      protectedNames: [],
    };
  }
  const deps = (c: AgentContext, model: ScriptedModel) => ({ load: async () => c, alreadyHandled: async () => false, model, now: () => now });
  const triage = (intent: string) => ({
    intent,
    urgency: 'normal',
    language: 'pl',
    service_id: null,
    appointment_id: null,
    preference: { date_from: null, date_to: null, weekdays: [] as Weekday[], time_of_day: [] },
    missing_info: [],
    automated_sender: false,
    summary: '',
    confidence: 0.95,
  });
  const msg = (text: string) => ({ externalId: text, conversationId: 'c', channel: 'sms' as const, text, receivedAt: now.epochMs });

  it.each([
    ['vet', 'Pies został potrącony przez samochód, krwawi!'],
    ['vet', 'Kot zjadł trutkę na szczury'],
    ['trades', 'Po waszym remoncie zalało sąsiada z dołu'],
  ] as const)('%s: "%s" escalates at once', async (id, text) => {
    const model = new ScriptedModel({ triage: triage('booking') });
    const out = await handleInbound(msg(text), deps(ctx(id), model));
    expect(out.route).toMatchObject({ kind: 'escalate', sendEmergencyText: true });
  });

  it.each([
    ['vet', 'Pies od wczoraj wymiotuje, kiedy możecie go przyjąć?'],
    ['vet', 'Jaką dawkę tabletek mam dać kotu?'],
    ['beauty', 'Po ostatniej farbie mam wysypkę, co robić?'],
  ] as const)('%s: "%s" always goes to a person', async (id, text) => {
    const model = new ScriptedModel({ triage: triage('info_question'), draft: { reply: 'Proszę przyjść.', offered_slot_ids: [], actions: [], confidence: 0.99, rationale: '' } });
    const out = await handleInbound(msg(text), deps(ctx(id), model));
    expect(out.route.kind === 'approval' && out.route.reasons).toContain('clinical_topic');
  });

  it('does not treat ordinary vet bookings as health topics', async () => {
    const model = new ScriptedModel({ triage: triage('info_question'), draft: { reply: 'Kartą, BLIK-iem albo gotówką.', offered_slot_ids: [], actions: [], confidence: 0.99, rationale: '' } });
    const out = await handleInbound(msg('Czy u lekarza można płacić kartą? Mam rodzinę z psem i kotem.'), deps(ctx('vet'), model));
    expect(out.route.kind).toBe('auto_send');
  });
});
