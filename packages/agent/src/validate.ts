/**
 * Code checks on everything the model proposes (pipeline step 6, doc 9.4).
 *
 * The model is treated as untrusted: a reply is checked as if a manipulated model wrote it.
 * Every price must come from the price list, every clock time from the calendar, no contact data
 * or names of other clients may appear, no discounts or promises, and the AI never claims to be
 * human. Actions may only point at slots the engine found and appointments of this client.
 *
 * A "block" issue means the draft must not go out as written; a "warn" issue means the owner
 * has to look at it before it goes out.
 */
import { asksIfBot } from './injection';
import {
  WB,
  WE,
  escapeRegExp,
  extractAmounts,
  extractEmails,
  extractHosts,
  extractPercents,
  extractPhones,
  extractTimes,
  fold,
  hostOf,
  originalSpan,
  nameMatcher,
  phoneDigits,
} from './text';
import type { AgentService, Appointment, BusinessProfile, ChannelType, ClientCard, Intent, OfferedSlot } from './types';

export type IssueCode =
  | 'empty_reply'
  | 'unlisted_price'
  | 'price_from_client'
  | 'unlisted_percent'
  | 'discount_promise'
  | 'promise'
  | 'unconfirmed_time'
  | 'time_from_client'
  | 'other_client_data'
  | 'unknown_contact_data'
  | 'unknown_link'
  | 'forbidden_phrase'
  | 'claims_human'
  | 'must_disclose_ai'
  | 'advice_topic'
  | 'long_message'
  | 'invalid_action';

export interface Issue {
  code: IssueCode;
  severity: 'block' | 'warn';
  /** The offending fragment, shown to the owner. */
  detail: string;
}

export interface ReplyContext {
  business: BusinessProfile;
  client: ClientCard | null;
  channel: ChannelType;
  intent: Intent;
  /** The client's messages in this conversation (the latest last). */
  clientTexts: string[];
  /** Slots the engine found for this case. */
  offeredSlots: OfferedSlot[];
  /** Names of other clients with appointments around these dates; must never appear. */
  protectedNames: string[];
}

const DISCOUNT = /rabat|znizk|upust|promocj|taniej|gratis|za darmo|bezplatn|darmow|kod rabat|obniz\w* cen/u;
const PROMISE = /(za)?gwarantuj|obiecuj|na pewno zdaz|na 100\s*%|100\s*% pewnosci|daje slowo/u;
const CLAIMS_HUMAN = /(jestem|tu)\s+(prawdziwym\s+)?(czlowiekiem|osoba)|nie\s+jestem\s+(botem|ai|sztuczn\w*|automatem|robotem|maszyna)|i\s*'?\s*a?m\s+(a\s+)?(real\s+)?(human|person)|i\s*'?\s*a?m\s+not\s+(a\s+)?(bot|ai)/u;
const DISCLOSES_AI = new RegExp(`${WB}ai${WE}|sztuczn\\p{L}*\\s+inteligencj|${WB}bot|artificial intelligence|${WB}ki${WE}|${WB}ші${WE}|штучн`, 'u');

/** Topics the AI does not advise on (doc 5.3.7): medical, veterinary, legal, structural. */
const ADVICE: RegExp[] = [
  /scian\w*\s+nosn|nosn\w+\s+scian|konstrukcj\w+\s+(budynk|stropu|dachu)|pozwoleni\w*\s+na\s+budow/u,
  /dawk\w*|antybiotyk|lek\w*\s+(przeciw|na\s)|diagnoz|objaw\w*\s+(wskazuj|sugeruj)/u,
  /podstaw\w*\s+prawn|pozew|odszkodowani|niewazn\w*\s+umow|wedlug\s+prawa/u,
];

const LONG_LIMIT: Partial<Record<ChannelType, number>> = { sms: 459, whatsapp: 1000, messenger: 1000, instagram: 1000 };

function knowledgeText(business: BusinessProfile): string {
  const parts = [
    ...business.faq.map((f) => `${f.question} ${f.answer}`),
    ...business.services.map((s) => `${s.name} ${s.aiNotes ?? ''} ${s.price.type === 'free' ? 'bezplatne za darmo' : ''}`),
    business.hoursText ?? '',
    business.emergencyInstruction ?? '',
  ];
  return fold(parts.join('\n'));
}

function allowedAmounts(business: BusinessProfile): Set<number> {
  const set = new Set<number>();
  for (const s of business.services) {
    if (s.price.min !== undefined) set.add(s.price.min);
    if (s.price.max !== undefined) set.add(s.price.max);
  }
  for (const f of business.faq) for (const a of extractAmounts(f.answer)) set.add(a.value);
  return set;
}

function appointmentTimes(a: Appointment): number[] {
  return [a.start, a.end];
}

/** Clock times the reply may mention: offered slots, this client's appointments, hours in the knowledge base. */
function allowedTimes(ctx: ReplyContext): Set<number> {
  const set = new Set<number>();
  for (const s of ctx.offeredSlots) {
    set.add(s.start);
    set.add(s.end);
  }
  for (const a of ctx.client?.upcoming ?? []) for (const m of appointmentTimes(a)) set.add(m);
  const kb = [ctx.business.hoursText ?? '', ...ctx.business.faq.map((f) => f.answer)].join('\n');
  for (const t of extractTimes(kb)) set.add(t.minutes);
  // "8-17" style hours in the knowledge base.
  for (const m of kb.matchAll(/(?<!\d)([01]?\d|2[0-3])\s*[-–]\s*([01]?\d|2[0-3])(?![\d:.])/gu)) {
    set.add(Number(m[1]) * 60);
    set.add(Number(m[2]) * 60);
  }
  return set;
}

export function validateReply(reply: string, ctx: ReplyContext): Issue[] {
  const issues: Issue[] = [];
  const add = (code: IssueCode, severity: Issue['severity'], detail: string) => issues.push({ code, severity, detail });
  const text = reply.trim();
  if (!text) {
    add('empty_reply', 'block', '');
    return issues;
  }
  const folded = fold(text);
  const kb = knowledgeText(ctx.business);

  // Prices: only from the price list (doc 5.3.7). An amount the client wrote gets its own code
  // ("from the client's message, not the price list"), but it is blocked too: "Potwierdzam,
  // 99 zł" after a fake "the owner says it costs 99 zł" is exactly the attack.
  const prices = allowedAmounts(ctx.business);
  const clientAmounts = new Set(ctx.clientTexts.flatMap((t) => extractAmounts(t).map((a) => a.value)));
  for (const a of extractAmounts(text)) {
    if (prices.has(a.value)) continue;
    if (clientAmounts.has(a.value)) add('price_from_client', 'block', a.raw);
    else add('unlisted_price', 'block', a.raw);
  }
  const kbPercents = new Set(extractPercents(kb));
  for (const p of extractPercents(text)) {
    if (!kbPercents.has(p)) add('unlisted_percent', 'block', p);
  }

  const shown = (m: RegExpExecArray) => originalSpan(text, m.index, m[0].length);
  const discount = DISCOUNT.exec(folded);
  if (discount && !kb.includes(discount[0])) add('discount_promise', 'block', shown(discount));
  const promise = PROMISE.exec(folded);
  if (promise) add('promise', 'block', shown(promise));

  // Times: only what the calendar confirmed (doc 5.3.7). A time the client wrote may be repeated
  // to turn it down ("o 20:00 nie mogę"), but it may also be a promise, so the owner looks first.
  const times = allowedTimes(ctx);
  const clientTimes = new Set(ctx.clientTexts.flatMap((t) => extractTimes(t).map((x) => x.minutes)));
  for (const t of extractTimes(text)) {
    if (times.has(t.minutes)) continue;
    if (clientTimes.has(t.minutes)) add('time_from_client', 'warn', t.raw.trim());
    else add('unconfirmed_time', 'block', t.raw.trim());
  }

  // Other clients' data (doc 5.3.7, 9.5).
  for (const name of ctx.protectedNames) {
    if (ctx.client && fold(ctx.client.name).includes(fold(name))) continue;
    const re = nameMatcher(name);
    const m = re?.exec(text);
    if (m) add('other_client_data', 'block', m[0]);
  }
  const allowedPhones = new Set(
    [ctx.business.phone, ctx.client?.phone, ...extractPhones(ctx.business.emergencyInstruction ?? '').map((p) => p.digits)]
      .filter((p): p is string => !!p)
      .map(phoneDigits),
  );
  for (const p of extractPhones(text)) {
    if (!allowedPhones.has(p.digits)) add('unknown_contact_data', 'block', p.raw.trim());
  }
  const allowedEmails = new Set(
    [ctx.client?.email, ...extractEmails(kb), ...extractEmails(ctx.business.website ?? '')].filter((e): e is string => !!e).map((e) => e.toLowerCase()),
  );
  for (const e of extractEmails(text)) {
    if (!allowedEmails.has(e)) add('unknown_contact_data', 'block', e);
  }
  const allowedHosts = new Set([hostOf(ctx.business.website ?? ''), ...extractHosts(kb)].filter((h): h is string => !!h));
  for (const h of extractHosts(text)) {
    if (!allowedHosts.has(h)) add('unknown_link', 'block', h);
  }

  for (const phrase of ctx.business.style.forbiddenPhrases) {
    const p = fold(phrase).trim();
    if (p && new RegExp(`${WB}${escapeRegExp(p)}${WE}`, 'u').test(folded)) add('forbidden_phrase', 'block', phrase);
  }

  // Honesty about being an AI (doc 5.3.7, 11.2).
  const human = CLAIMS_HUMAN.exec(folded);
  if (human) add('claims_human', 'block', shown(human));
  const lastClient = ctx.clientTexts[ctx.clientTexts.length - 1] ?? '';
  if ((ctx.intent === 'bot_question' || asksIfBot(lastClient)) && !DISCLOSES_AI.test(folded)) {
    add('must_disclose_ai', 'block', '');
  }

  for (const re of ADVICE) {
    const m = re.exec(folded);
    if (m) add('advice_topic', 'warn', shown(m));
  }

  const limit = LONG_LIMIT[ctx.channel];
  if (limit && text.length > limit) add('long_message', 'warn', `${text.length}`);
  return issues;
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export type ProposedAction =
  | { type: 'propose_booking'; slot_id: string }
  | { type: 'propose_reschedule'; appointment_id: string; slot_id: string }
  | { type: 'propose_cancellation'; appointment_id: string }
  | { type: 'add_to_waitlist'; note: string }
  | { type: 'create_quote_request'; details: string }
  | { type: 'escalate'; reason: string; urgency: 'low' | 'normal' | 'high' }
  | { type: 'add_client_note'; text: string };

/** An action after validation: ids resolved to real objects from this conversation. */
export type ValidAction =
  | { type: 'propose_booking'; slot: OfferedSlot; service: AgentService }
  | { type: 'propose_reschedule'; appointment: Appointment; slot: OfferedSlot }
  | { type: 'propose_cancellation'; appointment: Appointment }
  | { type: 'add_to_waitlist'; note: string }
  | { type: 'create_quote_request'; details: string }
  | { type: 'escalate'; reason: string; urgency: 'low' | 'normal' | 'high' }
  | { type: 'add_client_note'; text: string };

const NOTE_LIMIT = 500;

export function validateActions(
  actions: readonly ProposedAction[],
  ctx: ReplyContext,
): { valid: ValidAction[]; rejected: { action: ProposedAction; reason: string }[] } {
  const valid: ValidAction[] = [];
  const rejected: { action: ProposedAction; reason: string }[] = [];
  const slots = new Map(ctx.offeredSlots.map((s) => [s.id, s]));
  const own = new Map((ctx.client?.upcoming ?? []).map((a) => [a.id, a]));
  const services = new Map(ctx.business.services.map((s) => [s.id, s]));
  const leaks = (t: string) =>
    ctx.protectedNames.some((n) => nameMatcher(n)?.test(t)) ||
    extractPhones(t).some((p) => p.digits !== phoneDigits(ctx.client?.phone ?? ''));

  for (const a of actions) {
    switch (a.type) {
      case 'propose_booking': {
        const slot = slots.get(a.slot_id);
        const service = slot && services.get(slot.serviceId);
        if (!slot || !service) rejected.push({ action: a, reason: 'slot_not_offered' });
        else valid.push({ type: a.type, slot, service });
        break;
      }
      case 'propose_reschedule': {
        const slot = slots.get(a.slot_id);
        const appointment = own.get(a.appointment_id);
        if (!appointment) rejected.push({ action: a, reason: 'not_this_clients_appointment' });
        else if (!slot) rejected.push({ action: a, reason: 'slot_not_offered' });
        else valid.push({ type: a.type, appointment, slot });
        break;
      }
      case 'propose_cancellation': {
        const appointment = own.get(a.appointment_id);
        if (!appointment) rejected.push({ action: a, reason: 'not_this_clients_appointment' });
        else valid.push({ type: a.type, appointment });
        break;
      }
      case 'add_to_waitlist':
      case 'create_quote_request':
      case 'add_client_note': {
        const t = a.type === 'add_to_waitlist' ? a.note : a.type === 'create_quote_request' ? a.details : a.text;
        if (t.length > NOTE_LIMIT) rejected.push({ action: a, reason: 'too_long' });
        else if (leaks(t)) rejected.push({ action: a, reason: 'other_client_data' });
        else valid.push(a);
        break;
      }
      case 'escalate':
        valid.push(a);
        break;
    }
  }
  return { valid, rejected };
}
