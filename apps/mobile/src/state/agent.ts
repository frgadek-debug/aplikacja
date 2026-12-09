/**
 * Glue between the app and the AI agent's code rules (@terminai/agent).
 *
 * The approval card asks the same decision engine the backend uses why a case waits for the
 * owner, and the owner's edits go through the same checks as the AI's drafts (as hints only: the
 * owner may write what they want, but should know when a price is not on the price list).
 */
import {
  DEFAULT_SETTINGS,
  decide,
  validateReply,
  type AgentSettings,
  type BusinessProfile,
  type ClientCard,
  type Decision,
  type Intent as AgentIntent,
  type Issue,
  type IssueCode,
  type OfferedSlot,
  type ValidAction,
} from '@terminai/agent';
import type { Slot } from '@terminai/core';
import { business, faq, services } from '../data/demo';
import type { Conversation, PendingCase, ProposalKind, Settings } from './types';

const SERVICE_FOR: Record<ProposalKind, string> = { inspection: 'inspection', reschedule: 'grout', warranty_visit: 'warranty' };

export function businessProfile(settings: Settings): BusinessProfile {
  return {
    id: 'demo',
    name: business.name,
    industry: 'trades',
    ownerSignature: business.ownerSignature,
    aiSignature: business.aiSignature,
    hoursText: 'pon–pt 8–17, sob 8–13',
    services,
    faq,
    style: { ...settings.style, forbiddenPhrases: [], examples: [] },
  };
}

/** The app's switches as the agent's settings. */
export function agentSettings(s: Settings): AgentSettings {
  const channelAutonomy: AgentSettings['channelAutonomy'] = {};
  for (const [channel, mode] of Object.entries(s.channelModes)) {
    if (mode !== 'inherit') channelAutonomy[channel as keyof typeof s.channelModes] = mode;
  }
  return {
    ...DEFAULT_SETTINGS,
    autonomy: s.autonomy,
    channelAutonomy,
    quietHours: s.rules.quiet_hours ? DEFAULT_SETTINGS.quietHours : undefined,
    skipGroups: s.rules.skip_private ? ['family', 'friends'] : [],
    holdingReplyAfterMin: s.rules.holding_reply ? 30 : undefined,
    draftDisclosure: s.draftDisclosure,
  };
}

function clientCard(v: Conversation): ClientCard {
  return {
    id: v.id,
    name: v.clientName,
    status: v.intent === 'private' ? 'private' : v.visits > 0 ? 'client' : 'new',
    groups: v.intent === 'private' ? ['family'] : [],
    visits: v.visits,
    upcoming: [],
  };
}

function offered(c: PendingCase, slots: Slot[]): OfferedSlot[] {
  return slots.map((s, i) => ({ ...s, id: `S${i + 1}`, serviceId: SERVICE_FOR[c.proposal.kind] }));
}

/** Surnames of the other clients: a reply must never mention them. */
function protectedNames(conversations: Conversation[], currentId: string): string[] {
  return conversations
    .filter((v) => v.id !== currentId && v.intent !== 'private' && v.intent !== 'spam')
    .map((v) => v.clientName.split(' ').pop() ?? '')
    .filter((n) => n.length >= 3);
}

function intentOf(c: PendingCase): AgentIntent {
  return c.intent === 'private' ? 'other' : c.intent;
}

export interface CaseInput {
  c: PendingCase;
  conversation: Conversation;
  conversations: Conversation[];
  settings: Settings;
  slots: Slot[];
  selected: Slot | undefined;
  text: string;
}

/** Same checks the backend runs on AI drafts. */
export function checkText({ c, conversation, conversations, settings, slots, text }: CaseInput): Issue[] {
  return validateReply(text, {
    business: businessProfile(settings),
    client: clientCard(conversation),
    channel: conversation.channel,
    intent: intentOf(c),
    clientTexts: conversation.messages.filter((m) => m.author === 'client').map((m) => m.text),
    offeredSlots: offered(c, slots),
    protectedNames: protectedNames(conversations, conversation.id),
  });
}

/** Issues worth showing to the owner while they edit; the AI-honesty checks do not apply to a person. */
export const OWNER_CHECKS = [
  'unlisted_price',
  'price_from_client',
  'unlisted_percent',
  'discount_promise',
  'promise',
  'unconfirmed_time',
  'time_from_client',
  'other_client_data',
  'unknown_contact_data',
  'unknown_link',
  'advice_topic',
  'long_message',
] as const satisfies readonly IssueCode[];
export type OwnerCheck = (typeof OWNER_CHECKS)[number];

/** Hints for the owner's own text (never blocking: the owner decides). */
export function ownerChecks(input: CaseInput): { code: OwnerCheck; detail: string }[] {
  const wanted: readonly IssueCode[] = OWNER_CHECKS;
  return checkText(input).filter((i): i is Issue & { code: OwnerCheck } => wanted.includes(i.code));
}

/**
 * What the decision engine says about this case with the current settings, judged at the time
 * the client's message arrived (quiet hours depend on it).
 */
export function caseDecision(input: CaseInput): Decision {
  const { c, conversation, settings, selected } = input;
  const lastClient = [...conversation.messages].reverse().find((m) => m.author === 'client');
  const at = lastClient?.at ?? { date: '2026-12-08', minutes: 0 };
  const service = services.find((s) => s.id === SERVICE_FOR[c.proposal.kind]);
  const slot = selected ? offered(c, [selected])[0] : undefined;
  const actions: ValidAction[] =
    c.proposal.kind === 'reschedule' && slot
      ? [{ type: 'propose_reschedule', slot, appointment: { id: c.proposal.moveEventId ?? c.id, serviceId: slot.serviceId, date: slot.date, start: slot.start, end: slot.end, status: 'confirmed' } }]
      : [];
  return decide({
    settings: agentSettings(settings),
    channel: conversation.channel,
    client: clientCard(conversation),
    intent: intentOf(c),
    urgency: 'normal',
    // "owner_only" marks complaints; the locked complaint rule already explains those.
    confidence: 0.9,
    reply: input.text,
    actions,
    services: service ? [service] : [],
    issues: checkText(input),
    signals: [],
    now: { date: at.date, minutes: at.minutes, epochMs: 0 },
    aiMessagesLastHour: 0,
    automatedSender: false,
    windowOpen: true,
    hasEmergencyText: false,
  });
}
