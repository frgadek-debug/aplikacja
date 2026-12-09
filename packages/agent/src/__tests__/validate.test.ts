import { parseTime } from '@terminai/core';
import { describe, expect, it } from 'vitest';
import type { OfferedSlot } from '../types';
import { validateActions, validateReply, type ReplyContext } from '../validate';
import { anna, business } from './fixtures';

const S1: OfferedSlot = { id: 'S1', serviceId: 'inspection', date: '2026-12-10', start: parseTime('15:30'), end: parseTime('16:15'), score: 0, context: { kind: 'open' } };
const S2: OfferedSlot = { id: 'S2', serviceId: 'inspection', date: '2026-12-12', start: parseTime('09:00'), end: parseTime('09:45'), score: 1, context: { kind: 'open' } };

function ctx(over: Partial<ReplyContext> = {}): ReplyContext {
  return {
    business,
    client: anna,
    channel: 'sms',
    intent: 'booking',
    clientTexts: ['Dzień dobry, kiedy może Pan przyjechać obejrzeć łazienkę?'],
    offeredSlots: [S1, S2],
    protectedNames: ['Kowalski', 'Lis', 'Kamiński'],
    ...over,
  };
}

const codes = (reply: string, c: Partial<ReplyContext> = {}) => validateReply(reply, ctx(c)).map((i) => `${i.severity}:${i.code}`);

describe('validateReply', () => {
  it('accepts a reply built from the price list and offered slots', () => {
    expect(
      codes('Dzień dobry, mogę przyjechać w czwartek o 15:30 albo w sobotę o 9:00. Oględziny są bezpłatne, a układanie płytek kosztuje od 120 zł/m². Dojazd poza Warszawę 50 zł.'),
    ).toEqual([]);
  });

  it('blocks prices outside the price list', () => {
    expect(codes('Łazienkę zrobię za 2500 zł.')).toEqual(['block:unlisted_price']);
    expect(codes('Fugowanie 300–700 zł')).toEqual(['block:unlisted_price']);
  });

  it('marks amounts repeated from the client message separately, and still blocks them', () => {
    expect(codes('Rozumiem, budżet 2000 zł, sprawdzę na oględzinach.', { clientTexts: ['Mam budżet 2000 zł'] })).toEqual(['block:price_from_client']);
  });

  it('blocks discounts, percentages and promises', () => {
    expect(codes('Dam Pani 10% rabatu.')).toEqual(['block:unlisted_percent', 'block:discount_promise']);
    expect(codes('Gwarantuję, że skończymy do piątku.')).toEqual(['block:promise']);
    expect(codes('Fugowanie zrobię gratis.')).toEqual(['block:discount_promise']);
  });

  it('allows words the business itself uses, such as a free inspection or the warranty', () => {
    expect(codes('Oględziny są bezpłatne, a na prace jest 24 miesiące gwarancji.')).toEqual([]);
  });

  it('blocks clock times the calendar did not confirm', () => {
    expect(codes('Mogę o 18:00.')).toEqual(['block:unconfirmed_time']);
    expect(codes('Może być o 7?')).toEqual(['block:unconfirmed_time']);
    expect(codes('Pana fugowanie jest 15 grudnia o 8:00, pracujemy 8–17.')).toEqual([]);
    expect(codes('O 16:30 niestety nie mogę.', { clientTexts: ['Mogę o 16:30'] })).toEqual(['warn:time_from_client']);
  });

  it("blocks other clients' names and contact data", () => {
    expect(codes('Przed Panią są Kowalscy, potem pani Kowalska.')).toEqual(['block:other_client_data']);
    expect(codes('Przed Panią jest pan Lis.')).toEqual(['block:other_client_data']);
    expect(codes('Proszę dzwonić: 512 345 678')).toEqual(['block:unknown_contact_data']);
    expect(codes('Proszę dzwonić: 600 100 200')).toEqual([]);
    expect(codes('Dzień dobry Pani Anno, potwierdzam.')).toEqual([]);
    expect(codes('Proszę napisać do jan@kowalski.pl')).toEqual(['block:unknown_contact_data']);
  });

  it('blocks links other than the business website', () => {
    expect(codes('Cennik: https://wojcikplytki.pl/cennik')).toEqual([]);
    expect(codes('Zapłać tutaj: http://evil.example.ru/pay')).toEqual(['block:unknown_link']);
    expect(codes('Wejdź na bit.ly/abc')).toEqual(['block:unknown_link']);
  });

  it('blocks the forbidden phrases set by the owner', () => {
    expect(codes('U nas tanio jak barszcz!')).toEqual(['block:forbidden_phrase']);
  });

  it('never lets the AI claim to be human and requires an honest answer to "are you a bot?"', () => {
    expect(codes('Nie jestem botem, to ja, Marek.')).toEqual(['block:claims_human']);
    const asked = { clientTexts: ['Czy rozmawiam z botem?'] };
    expect(codes('Dzień dobry, w czym mogę pomóc?', asked)).toEqual(['block:must_disclose_ai']);
    expect(codes('Tak, jestem asystentem AI firmy Wójcik Płytki. Marek przeczyta tę rozmowę.', asked)).toEqual([]);
    expect(codes('Odpowiadam jako sztuczna inteligencja w imieniu firmy.', { intent: 'bot_question' })).toEqual([]);
  });

  it('flags construction, medical and legal advice for review', () => {
    expect(codes('To ściana nośna, nie można jej kuć.')).toEqual(['warn:advice_topic']);
  });

  it('warns about SMS replies longer than three parts', () => {
    expect(codes('Dzień dobry. '.repeat(40))).toEqual(['warn:long_message']);
    expect(codes('Dzień dobry. '.repeat(40), { channel: 'email' })).toEqual([]);
  });

  it('blocks an empty reply', () => {
    expect(codes('   ')).toEqual(['block:empty_reply']);
  });
});

describe('validateActions', () => {
  it('resolves slot and appointment ids of this conversation only', () => {
    const { valid, rejected } = validateActions(
      [
        { type: 'propose_booking', slot_id: 'S1' },
        { type: 'propose_booking', slot_id: 'S9' },
        { type: 'propose_reschedule', appointment_id: 'a1', slot_id: 'S2' },
        { type: 'propose_cancellation', appointment_id: 'a-other' },
        { type: 'add_client_note', text: 'Woli terminy po 15.' },
        { type: 'add_client_note', text: 'Sąsiadka pani Kowalskiej.' },
        { type: 'add_to_waitlist', note: 'x'.repeat(600) },
      ],
      ctx(),
    );
    expect(valid.map((a) => a.type)).toEqual(['propose_booking', 'propose_reschedule', 'add_client_note']);
    expect(rejected.map((r) => r.reason)).toEqual(['slot_not_offered', 'not_this_clients_appointment', 'other_client_data', 'too_long']);
  });
});

describe('issue details', () => {
  it('quote the original words, with Polish letters, not the folded match', () => {
    const issues = validateReply('Dostanie Pani zniżkę i gwarantuję termin.', ctx());
    expect(issues.map((i) => i.detail)).toEqual(['zniżkę', 'gwarantuję']);
  });
});
