/**
 * The message pipeline (doc 5.3.2), from an incoming message to a decision:
 *
 *   [1–2] received and normalised by the channel connector (outside this package)
 *   [3]   identify the sender: private or blocked contacts stop here, before any model call
 *   [4]   triage: intent, urgency, language and extracted data (fast model, JSON)
 *   [5]   look up free slots with the availability engine (code), then draft (model, JSON)
 *   [6]   validate the draft and the proposed actions (code)
 *   [7]   decide: skip, inbox only, approval queue, automatic send with delay, escalation
 *   [8–9] execution and the audit log happen outside, from the returned outcome
 *
 * The model never gets a tool that reaches the database. Everything it sees is loaded here by
 * conversation id, which comes from the channel, not from the model (doc 9.5, point 3).
 */
import {
  addDays,
  daysBetween,
  findSlots,
  type BusyBlock,
  type LocalDate,
  type PlaceId,
  type TravelEstimator,
  type WorkingHours,
} from '@terminai/core';
import { composeReply, emergencyReply, holdingReply } from './compose';
import { asksForHuman, asksIfBot, scanInbound, type InjectionSignal } from './injection';
import type { LanguageModel, ModelFailure, ModelTier, ModelUsage, StructuredRequest, StructuredResult } from './llm/model';
import { escapeRegExp, fold } from './text';
import { contactSkip, decide, inQuietHours, type Clock, type Notify, type Route } from './policy';
import { DRAFT_INSTRUCTIONS, TRIAGE_INSTRUCTIONS, businessContext, draftInput, triageInput, type PromptInput } from './prompt';
import { DraftSchema, TriageSchema, type Triage } from './schema';
import {
  WINDOWED_CHANNELS,
  type AgentService,
  type AgentSettings,
  type Autonomy,
  type BusinessProfile,
  type ChannelType,
  type ClientCard,
  type ConversationMessage,
  type InboundMessage,
  type OfferedSlot,
} from './types';
import { validateActions, validateReply, type Issue, type ProposedAction, type ReplyContext, type ValidAction } from './validate';

/** What the availability engine needs, loaded for this business. */
export interface CalendarSnapshot {
  workingHours: WorkingHours;
  holidays: LocalDate[];
  /** Busy time, without holds that belong to this conversation (the client may take them). */
  busy: BusyBlock[];
  stepMin: number;
  maxDaysAhead: number;
  /** Allowed windows per service tag, e.g. inspections only after 15:00. */
  windowsByTag?: Record<string, WorkingHours>;
  maxPerDayByTag?: Record<string, number>;
  travel?: TravelEstimator;
  /** Where on-site services for this client happen. */
  clientPlace?: PlaceId;
}

/** Everything about one conversation the agent may know. Nothing about other clients. */
export interface AgentContext {
  business: BusinessProfile;
  settings: AgentSettings;
  client: ClientCard | null;
  /** Earlier messages of this conversation, oldest first, without the new one. */
  history: ConversationMessage[];
  calendar: CalendarSnapshot;
  aiMessagesLastHour: number;
  /** Names of other clients in the calendar; used only to catch leaks in drafts. */
  protectedNames: string[];
}

export interface AgentDeps {
  load(conversationId: string): Promise<AgentContext>;
  /** Webhook retries carry the same channel id; handle each message once (doc 9.4). */
  alreadyHandled(externalId: string): Promise<boolean>;
  model: LanguageModel;
  now(): Clock;
  random?: () => number;
}

export interface AgentDraft {
  /** Ready to send: the reply with disclosure and signature added by code. */
  text: string;
  /** The model's reply as written. */
  reply: string;
  offeredSlots: OfferedSlot[];
  actions: ValidAction[];
  rejectedActions: { action: ProposedAction; reason: string }[];
  issues: Issue[];
  confidence: number;
  rationale: string;
  tier: ModelTier;
}

export interface AgentOutcome {
  conversationId: string;
  externalId: string;
  route: Route;
  notify: Notify;
  autonomy?: Autonomy;
  triage?: Triage;
  signals: InjectionSignal[];
  draft?: AgentDraft;
  /** Owner-configured emergency text to send immediately. */
  emergencyText?: string;
  /** Offered slots to hold while the client decides. */
  holds: { slot: OfferedSlot; expiresAt: number }[];
  /** For automatic sends: when the message leaves the outbox (it can be stopped until then). */
  sendAt?: number;
  /** "We will get back to you" if the owner has not acted by then. */
  holdingReply?: { at: number; text: string };
  usage: ModelUsage[];
  failure?: ModelFailure;
}

const HISTORY_LIMIT = 20;
const SLOT_INTENTS = new Set(['booking', 'reschedule', 'confirmation', 'quote_request']);
const SEARCH_DAYS = 21;

/** Meta channels: free-form replies only within 24 hours of the client's last message (doc 8). */
export function canSendFreeform(channel: ChannelType, lastClientMessageAt: number, nowMs: number): boolean {
  if (!WINDOWED_CHANNELS.includes(channel)) return true;
  return nowMs - lastClientMessageAt < 24 * 3_600_000;
}

async function generateWithRetry<T>(model: LanguageModel, req: StructuredRequest<T>, usage: ModelUsage[]): Promise<StructuredResult<T>> {
  let result = await model.generate(req);
  if (result.usage) usage.push(result.usage);
  // Answers that do not match the schema are rejected and retried once (doc 9.4).
  if (!result.ok && result.error === 'invalid_output') {
    result = await model.generate(req);
    if (result.usage) usage.push(result.usage);
  }
  return result;
}

/** Ids from the model are only hints: keep them when they point at real things of this conversation. */
function sanitizeTriage(t: Triage, ctx: AgentContext, text: string): Triage {
  const serviceIds = new Set(ctx.business.services.map((s) => s.id));
  const ownAppointments = new Set((ctx.client?.upcoming ?? []).map((a) => a.id));
  const isDate = (d: string | null) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);
  let intent = t.intent;
  if (asksForHuman(text)) intent = 'human_request';
  else if (intent === 'other' && asksIfBot(text)) intent = 'bot_question';
  return {
    ...t,
    intent,
    service_id: t.service_id && serviceIds.has(t.service_id) ? t.service_id : null,
    appointment_id: t.appointment_id && ownAppointments.has(t.appointment_id) ? t.appointment_id : null,
    preference: {
      date_from: isDate(t.preference.date_from),
      date_to: isDate(t.preference.date_to),
      weekdays: t.preference.weekdays.filter((w) => Number.isInteger(w) && w >= 0 && w <= 6),
      time_of_day: t.preference.time_of_day,
    },
    confidence: Math.min(1, Math.max(0, t.confidence)),
  };
}

/** Keyword match on folded text, whole-word prefixes: "zalał" finds "zalało", "zalała". */
export function mentions(text: string, keywords: readonly string[] | undefined): string | null {
  if (!keywords?.length) return null;
  const t = fold(text);
  for (const k of keywords) {
    const f = fold(k).trim();
    if (f && new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(f)}`, 'u').test(t)) return k;
  }
  return null;
}

function serviceFor(t: Triage, ctx: AgentContext): AgentService | undefined {
  const byId = (id: string | null | undefined) => ctx.business.services.find((s) => s.id === id);
  if (t.service_id) return byId(t.service_id);
  const appointment = ctx.client?.upcoming.find((a) => a.id === t.appointment_id);
  return byId(appointment?.serviceId);
}

/** Free slots for the request, computed by the engine (doc 9.3), never by the model. */
export function slotsFor(t: Triage, service: AgentService, ctx: AgentContext, now: Clock): OfferedSlot[] {
  const cal = ctx.calendar;
  const from = t.preference.date_from && t.preference.date_from > now.date ? t.preference.date_from : now.date;
  const to = t.preference.date_to && t.preference.date_to >= from ? t.preference.date_to : null;
  const busy = cal.busy.filter((b) => !(t.appointment_id && b.id === t.appointment_id));
  const run = (start: LocalDate, days: number, withPreferences: boolean) =>
    findSlots({
      from: start,
      days,
      now,
      workingHours: cal.workingHours,
      holidays: cal.holidays,
      busy,
      service: { durationMin: service.durationMin, onSite: service.onSite, tag: service.tag },
      rules: {
        minLeadMin: ctx.settings.minLeadMin,
        maxDaysAhead: cal.maxDaysAhead,
        stepMin: cal.stepMin,
        windows: service.tag ? cal.windowsByTag?.[service.tag] : undefined,
        maxPerDay: service.tag ? cal.maxPerDayByTag?.[service.tag] : undefined,
      },
      destination: service.onSite ? (cal.clientPlace ?? null) : null,
      travel: cal.travel,
      preferences: withPreferences
        ? {
            weekdays: t.preference.weekdays.length ? (t.preference.weekdays as (0 | 1 | 2 | 3 | 4 | 5 | 6)[]) : undefined,
            timeOfDay: t.preference.time_of_day.length ? t.preference.time_of_day : undefined,
          }
        : undefined,
      limit: 5,
      perDay: 2,
    });
  let slots = run(from, to ? daysBetween(from, to) + 1 : SEARCH_DAYS, true);
  // Nothing in the asked range: offer the nearest alternatives instead (doc 5.3.1).
  if (slots.length === 0 && to) slots = run(addDays(to, 1), SEARCH_DAYS, false);
  return slots.map((s, i) => ({ ...s, id: `S${i + 1}`, serviceId: service.id }));
}

function draftTier(t: Triage, historyLength: number): ModelTier {
  if (t.intent === 'complaint' || t.intent === 'quote_request') return 'strong';
  if (historyLength > 8 || t.confidence < 0.6) return 'strong';
  return 'fast';
}

/** The parts of a decision that do not depend on the model. */
function decisionInput(ctx: AgentContext, msg: InboundMessage, now: Clock, signals: InjectionSignal[], windowOpen: boolean, random?: () => number) {
  return {
    settings: ctx.settings,
    channel: msg.channel,
    client: ctx.client,
    now,
    aiMessagesLastHour: ctx.aiMessagesLastHour,
    automatedSender: false,
    windowOpen,
    hasEmergencyText: !!ctx.business.emergencyInstruction,
    signals,
    random,
  };
}

export async function handleInbound(msg: InboundMessage, deps: AgentDeps): Promise<AgentOutcome> {
  const base = { conversationId: msg.conversationId, externalId: msg.externalId, holds: [], usage: [] as ModelUsage[] };
  if (await deps.alreadyHandled(msg.externalId)) {
    return { ...base, route: { kind: 'skip', reason: 'duplicate' }, notify: 'none', signals: [] };
  }

  const ctx = await deps.load(msg.conversationId);
  const now = deps.now();

  // [3] Private and blocked contacts: stop before anything is sent to a model.
  const skip = contactSkip(ctx.client, ctx.settings);
  if (skip) return { ...base, route: { kind: 'skip', reason: skip }, notify: 'none', signals: [] };

  const signals = scanInbound(msg.text);
  const inbound: ConversationMessage = { id: msg.externalId, author: 'client', text: msg.text, at: msg.receivedAt };
  const history = [...ctx.history, inbound].slice(-HISTORY_LIMIT);
  const prompt: PromptInput = {
    now,
    channel: msg.channel,
    client: ctx.client,
    history,
    services: ctx.business.services,
    attachments: msg.attachments,
  };
  const business = businessContext(ctx.business);
  const usage = base.usage;
  const windowOpen = canSendFreeform(msg.channel, msg.receivedAt, now.epochMs);
  const aiUnavailable = (failure: ModelFailure, triage?: Triage): AgentOutcome => ({
    ...base,
    route: { kind: 'approval', reasons: ['ai_unavailable'] },
    notify: 'push',
    triage,
    signals,
    failure,
  });

  // [4] Triage.
  const triaged = await generateWithRetry(
    deps.model,
    { tier: 'fast', task: 'triage', instructions: TRIAGE_INSTRUCTIONS, businessContext: business, input: triageInput(prompt), schema: TriageSchema, maxTokens: 2000 },
    usage,
  );
  // Emergencies named by the industry template escalate whatever the model thought, and even when
  // the model is down (doc 5.3.8).
  const urgentWord = mentions(msg.text, ctx.business.urgentKeywords);
  if (!triaged.ok) {
    if (!urgentWord) return aiUnavailable(triaged.error);
    const d = decide({ ...decisionInput(ctx, msg, now, signals, windowOpen, deps.random), intent: 'urgent', urgency: 'high', confidence: 1, reply: '', actions: [], services: [], issues: [] });
    const emergencyText = d.route.kind === 'escalate' && d.route.sendEmergencyText ? (emergencyReply(ctx.business) ?? undefined) : undefined;
    return { ...base, route: d.route, notify: d.notify, autonomy: d.autonomy, signals, emergencyText, failure: triaged.error };
  }
  const triage = sanitizeTriage(triaged.value, ctx, msg.text);
  if (urgentWord) {
    triage.intent = 'urgent';
    triage.urgency = 'high';
  }
  const clinical = mentions(msg.text, ctx.business.clinicalKeywords) !== null;

  const decisionBase = {
    ...decisionInput(ctx, msg, now, signals, windowOpen, deps.random),
    intent: triage.intent,
    urgency: triage.urgency,
    automatedSender: triage.automated_sender,
    clinical,
  };

  // Spam, emergencies, level 0 and plain thanks need no drafted reply.
  const early = decide({ ...decisionBase, confidence: triage.confidence, reply: '', actions: [], services: [], issues: [] });
  if (early.route.kind === 'skip' || early.route.kind === 'inbox_only' || early.route.kind === 'escalate' || triage.intent === 'thanks') {
    const route: Route = triage.intent === 'thanks' && early.route.kind === 'approval' ? { kind: 'inbox_only' } : early.route;
    const emergencyText = route.kind === 'escalate' && route.sendEmergencyText ? (emergencyReply(ctx.business, triage.language) ?? undefined) : undefined;
    return { ...base, route, notify: route.kind === 'inbox_only' ? 'silent' : early.notify, autonomy: early.autonomy, triage, signals, emergencyText };
  }

  // [5] Slots from the engine, then the draft.
  const service = serviceFor(triage, ctx);
  const slots = service && SLOT_INTENTS.has(triage.intent) ? slotsFor(triage, service, ctx, now) : [];
  const tier = draftTier(triage, history.length);
  const drafted = await generateWithRetry(
    deps.model,
    {
      tier,
      task: 'draft',
      instructions: DRAFT_INSTRUCTIONS,
      businessContext: business,
      input: draftInput({ ...prompt, triage, slots }),
      schema: DraftSchema,
      maxTokens: 4000,
    },
    usage,
  );
  if (!drafted.ok) return aiUnavailable(drafted.error, triage);
  const draft = drafted.value;

  // [6] Validation by code.
  const replyCtx: ReplyContext = {
    business: ctx.business,
    client: ctx.client,
    channel: msg.channel,
    intent: triage.intent,
    clientTexts: history.filter((m) => m.author === 'client').map((m) => m.text),
    offeredSlots: slots,
    protectedNames: ctx.protectedNames,
  };
  const issues = validateReply(draft.reply, replyCtx);
  const unknownSlots = draft.offered_slot_ids.filter((id) => !slots.some((s) => s.id === id));
  for (const id of unknownSlots) issues.push({ code: 'invalid_action', severity: 'block', detail: id });
  const offeredSlots = slots.filter((s) => draft.offered_slot_ids.includes(s.id));
  const { valid, rejected } = validateActions(draft.actions, replyCtx);
  for (const r of rejected) issues.push({ code: 'invalid_action', severity: 'block', detail: `${r.action.type}: ${r.reason}` });

  const involved = new Map<string, AgentService>();
  if (service) involved.set(service.id, service);
  for (const a of valid) if (a.type === 'propose_booking') involved.set(a.service.id, a.service);

  // [7] Decision.
  const decision = decide({
    ...decisionBase,
    confidence: Math.min(triage.confidence, draft.confidence),
    reply: draft.reply,
    actions: valid,
    services: [...involved.values()],
    issues,
  });

  const firstAiMessage = !ctx.history.some((m) => m.author === 'ai');
  const auto = decision.route.kind === 'auto_send';
  const text = composeReply(draft.reply, ctx.business, {
    mode: auto ? 'auto' : 'approved',
    firstAiMessage,
    draftDisclosure: ctx.settings.draftDisclosure,
    language: triage.language,
  });
  const holdUntil = now.epochMs + ctx.settings.holdTtlMin * 60_000;
  const holdingAfter = ctx.settings.holdingReplyAfterMin;
  const holdingReplyAt = holdingAfter !== undefined ? now.epochMs + holdingAfter * 60_000 : undefined;

  return {
    ...base,
    route: decision.route,
    notify: decision.notify,
    autonomy: decision.autonomy,
    triage,
    signals,
    draft: {
      text,
      reply: draft.reply,
      offeredSlots,
      actions: valid,
      rejectedActions: rejected,
      issues,
      confidence: draft.confidence,
      rationale: draft.rationale,
      tier,
    },
    holds: issues.some((i) => i.severity === 'block') ? [] : offeredSlots.map((slot) => ({ slot, expiresAt: holdUntil })),
    sendAt: decision.route.kind === 'auto_send' ? now.epochMs + decision.route.delayMin * 60_000 : undefined,
    holdingReply:
      decision.route.kind === 'approval' && holdingReplyAt !== undefined && windowOpen && !inQuietHours(ctx.settings.quietHours, now)
        ? { at: holdingReplyAt, text: holdingReply(ctx.business, triage.language) }
        : undefined,
  };
}
