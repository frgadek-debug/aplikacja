/**
 * A tiler in Warsaw, the same business as the app's demo. Tuesday 8 December 2026, 7:41.
 */
import { interval, parseTime, polishPublicHolidays, type BusyBlock, type WorkingHours } from '@terminai/core';
import type { AgentContext, AgentDeps } from '../orchestrator';
import type { LanguageModel } from '../llm/model';
import type { Clock } from '../policy';
import { DEFAULT_SETTINGS, type AgentSettings, type BusinessProfile, type ClientCard, type InboundMessage } from '../types';

export const NOW: Clock = { date: '2026-12-08', minutes: parseTime('07:41'), epochMs: Date.UTC(2026, 11, 8, 6, 41) };

export const business: BusinessProfile = {
  id: 'b1',
  name: 'Wójcik Płytki',
  industry: 'trades',
  ownerSignature: 'Marek Wójcik, Wójcik Płytki',
  aiSignature: 'Asystent AI firmy Wójcik Płytki',
  address: 'Warszawa, Ochota',
  hoursText: 'pon–pt 8–17, sob 8–13',
  phone: '600 100 200',
  website: 'https://wojcikplytki.pl',
  emergencyInstruction: 'zadzwoń pod 600 100 200.',
  services: [
    { id: 'inspection', name: 'Oględziny i wycena', durationMin: 45, onSite: true, price: { type: 'free' }, tag: 'inspection', aiNotes: 'Przy wycenach zawsze proponuj najpierw oględziny.' },
    { id: 'bathroom', name: 'Układanie płytek w łazience', durationMin: 480, onSite: true, price: { type: 'from', min: 120, unit: 'm²' }, requiresApproval: true },
    { id: 'grout', name: 'Fugowanie', durationMin: 240, onSite: true, price: { type: 'range', min: 300, max: 600 } },
    { id: 'silicone', name: 'Silikonowanie', durationMin: 60, onSite: true, price: { type: 'fixed', min: 150 } },
  ],
  faq: [
    { question: 'Gdzie działacie?', answer: 'Warszawa i okolice do 30 km. Dojazd poza Warszawę: 50 zł.' },
    { question: 'Jak można zapłacić?', answer: 'Przelewem lub gotówką po odbiorze prac.' },
    { question: 'Czy jest gwarancja?', answer: '24 miesiące gwarancji na wykonane prace.' },
  ],
  style: { form: 'formal', length: 'short', emoji: 'never', forbiddenPhrases: ['tanio jak barszcz'], examples: ['Dzień dobry, mogę przyjechać w czwartek po 15:00. Pozdrawiam, Marek'] },
};

export const anna: ClientCard = {
  id: 'c1',
  name: 'Anna Nowak',
  phone: '501 234 567',
  status: 'client',
  groups: [],
  visits: 1,
  upcoming: [{ id: 'a1', serviceId: 'grout', date: '2026-12-15', start: parseTime('08:00'), end: parseTime('12:00'), status: 'confirmed' }],
};

const day = interval('08:00', '17:00');
export const workingHours: WorkingHours = { 1: [day], 2: [day], 3: [day], 4: [day], 5: [day], 6: [interval('08:00', '13:00')] };
const afterWork = interval('15:00', '17:00');
export const inspectionWindows: WorkingHours = { 1: [afterWork], 2: [afterWork], 3: [afterWork], 4: [afterWork], 5: [afterWork], 6: [interval('08:00', '12:00')] };

const block = (id: string, date: string, s: string, e: string, title: string, place: string): BusyBlock => ({
  id,
  date,
  start: parseTime(s),
  end: parseTime(e),
  kind: 'job',
  title,
  place,
});

export const busy: BusyBlock[] = [
  block('e2', '2026-12-08', '08:00', '14:00', 'Fugowanie łazienki Kowalskich', 'dluga'),
  block('e4', '2026-12-09', '08:00', '12:00', 'Silikonowanie u Kowalskich', 'dluga'),
  block('e6', '2026-12-10', '08:00', '15:00', 'Kuchnia Lisów: płytki nad blatem', 'grojecka'),
  block('kam', '2026-12-11', '08:00', '12:00', 'Fugowanie tarasu Kamińskich', 'mokotowska'),
];

export function context(overrides: Partial<AgentContext> = {}, settings: Partial<AgentSettings> = {}): AgentContext {
  return {
    business,
    settings: { ...DEFAULT_SETTINGS, ...settings },
    client: anna,
    history: [],
    calendar: {
      workingHours,
      holidays: polishPublicHolidays(2026),
      busy,
      stepMin: 15,
      maxDaysAhead: 60,
      windowsByTag: { inspection: inspectionWindows },
      maxPerDayByTag: { inspection: 2 },
      travel: (from, to) => (from && to && from !== to ? 30 : 0),
      clientPlace: 'ochota',
    },
    aiMessagesLastHour: 0,
    protectedNames: ['Kowalski', 'Lis', 'Kamiński'],
    ...overrides,
  };
}

export function inbound(text: string, extra: Partial<InboundMessage> = {}): InboundMessage {
  return { externalId: `m-${text.length}`, conversationId: 'conv1', channel: 'sms', text, receivedAt: NOW.epochMs - 60_000, ...extra };
}

export function deps(model: LanguageModel, ctx: AgentContext = context(), handled = false): AgentDeps & { loads: string[] } {
  const loads: string[] = [];
  return {
    loads,
    model,
    now: () => NOW,
    random: () => 0.5,
    alreadyHandled: async () => handled,
    load: async (id) => {
      loads.push(id);
      return ctx;
    },
  };
}

/** A triage answer with sensible defaults. */
export function triage(over: Record<string, unknown> = {}) {
  return {
    intent: 'booking',
    urgency: 'normal',
    language: 'pl',
    service_id: 'inspection',
    appointment_id: null,
    preference: { date_from: null, date_to: null, weekdays: [], time_of_day: [] },
    missing_info: [],
    automated_sender: false,
    summary: 'Klientka prosi o termin oględzin.',
    confidence: 0.9,
    ...over,
  };
}
