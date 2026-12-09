/**
 * Decision engine (pipeline step 7, doc 5.3.4–5.3.9).
 *
 * Given what the model proposed and what the validator found, decide what happens to the reply:
 * skip, file it in the inbox only, put it in the approval queue, send it automatically after a
 * delay, or escalate. Pure function: everything it needs is in the input, including the clock.
 *
 * The owner's settings can only make the AI more careful than the hard limits below, never less:
 * complaints always go to the owner, suspicious or failed drafts never go out on their own,
 * nothing is sent automatically in quiet hours or outside a channel's reply window.
 */
import { weekdayOf, type LocalDate, type Minutes } from '@terminai/core';
import type { InjectionSignal } from './injection';
import type { Issue, ValidAction } from './validate';
import type { AgentService, AgentSettings, Autonomy, ChannelType, ClientCard, Intent, QuietHours, Urgency } from './types';

export interface Clock {
  date: LocalDate;
  minutes: Minutes;
  epochMs: number;
}

/** Why a reply was not sent automatically. Shown to the owner on the approval card. */
export type HoldReason =
  | 'drafts_mode'
  | 'complaint_locked'
  | 'human_requested'
  | 'unclear_case'
  | 'low_confidence'
  | 'draft_blocked'
  | 'needs_review'
  | 'suspected_manipulation'
  | 'quiet_hours'
  | 'rate_limited'
  | 'automated_sender'
  | 'channel_window_closed'
  | 'action_needs_approval'
  | 'new_client'
  | 'service_requires_approval'
  | 'price_above_threshold'
  | 'escalation_requested'
  | 'empty_reply'
  /** The model failed (refusal, outage, invalid answers twice): the owner replies by hand. */
  | 'ai_unavailable'
  /** A health topic at a vet or physiotherapist: always a person (doc 11.2). */
  | 'clinical_topic';

export type SkipReason = 'private_contact' | 'blocked_contact' | 'skipped_group' | 'spam' | 'duplicate';

export type Route =
  | { kind: 'skip'; reason: SkipReason }
  /** Level 0: label and summarise only; the owner sees a suggestion in the inbox. */
  | { kind: 'inbox_only' }
  | { kind: 'approval'; reasons: HoldReason[] }
  | { kind: 'auto_send'; delayMin: number }
  /** Urgent: push with sound now; the owner-configured emergency text may go out immediately. */
  | { kind: 'escalate'; sendEmergencyText: boolean; reasons: HoldReason[] };

export type Notify = 'none' | 'silent' | 'push' | 'urgent';

export interface DecisionInput {
  settings: AgentSettings;
  channel: ChannelType;
  client: ClientCard | null;
  intent: Intent;
  urgency: Urgency;
  confidence: number;
  reply: string;
  actions: ValidAction[];
  /** Services the reply is about (for "always approve" and price thresholds). */
  services: AgentService[];
  issues: Issue[];
  signals: InjectionSignal[];
  now: Clock;
  aiMessagesLastHour: number;
  automatedSender: boolean;
  /** False when a Meta channel's 24-hour window is closed (doc 8). */
  windowOpen: boolean;
  hasEmergencyText: boolean;
  /** The message touches a health topic listed by the industry template. */
  clinical?: boolean;
  /** Random number source for "human pace"; injected for tests. */
  random?: () => number;
}

export interface Decision {
  route: Route;
  notify: Notify;
  autonomy: Autonomy;
}

/** Intents the AI may answer on its own at level 2 (doc 5.3.4: "safe" replies). */
const SAFE_AT_LEVEL_2: readonly Intent[] = ['info_question', 'price_question', 'booking', 'quote_request', 'thanks', 'bot_question'];
/** Intents that always go to a person, whatever the level. */
const ALWAYS_OWNER: readonly Intent[] = ['complaint', 'human_request', 'other'];
const BOOKING_ACTIONS = new Set<ValidAction['type']>(['propose_booking', 'propose_reschedule', 'propose_cancellation']);

/**
 * The level that applies to this message. Channel and intent overrides both count when set; if
 * both are set the more careful one wins ("SMS in mode 1" beats "availability questions alone").
 */
export function effectiveAutonomy(settings: AgentSettings, channel: ChannelType, intent: Intent): Autonomy {
  const overrides = [settings.channelAutonomy[channel], settings.intentAutonomy[intent]].filter((a): a is Autonomy => a !== undefined);
  if (overrides.length === 0) return settings.autonomy;
  return Math.min(...overrides) as Autonomy;
}

export function inQuietHours(q: QuietHours | undefined, now: Clock): boolean {
  if (!q) return false;
  if (q.days.includes(weekdayOf(now.date))) return true;
  if (q.from === q.to) return false;
  return q.from < q.to ? now.minutes >= q.from && now.minutes < q.to : now.minutes >= q.from || now.minutes < q.to;
}

/** Contacts the AI never answers (doc 5.3.2 step 3, 5.3.5). Checked before any model call. */
export function contactSkip(client: ClientCard | null, settings: AgentSettings): SkipReason | null {
  if (!client) return null;
  if (client.status === 'blocked') return 'blocked_contact';
  if (client.status === 'private') return 'private_contact';
  if (client.groups.some((g) => settings.skipGroups.includes(g))) return 'skipped_group';
  return null;
}

function maxPrice(s: AgentService): number | undefined {
  return s.price.max ?? s.price.min;
}

export function decide(input: DecisionInput): Decision {
  const { settings } = input;
  const autonomy = effectiveAutonomy(settings, input.channel, input.intent);

  const skip = contactSkip(input.client, settings);
  if (skip) return { route: { kind: 'skip', reason: skip }, notify: 'none', autonomy };
  if (input.intent === 'spam') return { route: { kind: 'skip', reason: 'spam' }, notify: 'none', autonomy };

  if (input.intent === 'urgent' || input.urgency === 'high') {
    // The emergency text is the owner's own words from settings, so it may go out at level 1+.
    const sendEmergencyText = autonomy >= 1 && input.hasEmergencyText && input.windowOpen;
    return { route: { kind: 'escalate', sendEmergencyText, reasons: [] }, notify: 'urgent', autonomy };
  }

  if (autonomy === 0) return { route: { kind: 'inbox_only' }, notify: 'silent', autonomy };

  const reasons: HoldReason[] = [];
  const hold = (r: HoldReason) => {
    if (!reasons.includes(r)) reasons.push(r);
  };

  if (autonomy === 1) hold('drafts_mode');
  if (input.intent === 'complaint') hold('complaint_locked');
  if (input.intent === 'human_request') hold('human_requested');
  if (input.intent === 'other') hold('unclear_case');
  if (!input.reply.trim()) hold('empty_reply');
  if (input.confidence < settings.minConfidence) hold('low_confidence');
  if (input.issues.some((i) => i.severity === 'block')) hold('draft_blocked');
  else if (input.issues.length > 0) hold('needs_review');
  if (input.signals.length > 0) hold('suspected_manipulation');
  if (inQuietHours(settings.quietHours, input.now)) hold('quiet_hours');
  if (input.aiMessagesLastHour >= settings.maxAiMessagesPerHour) hold('rate_limited');
  if (input.automatedSender) hold('automated_sender');
  if (!input.windowOpen) hold('channel_window_closed');
  if (input.actions.some((a) => a.type === 'escalate')) hold('escalation_requested');
  if (input.clinical) hold('clinical_topic');

  const bookingActions = input.actions.filter((a) => BOOKING_ACTIONS.has(a.type));
  // Complaints, unclear cases and requests for a person already have their own reason.
  if (autonomy === 2 && !ALWAYS_OWNER.includes(input.intent)) {
    if (!SAFE_AT_LEVEL_2.includes(input.intent) || bookingActions.length > 0) hold('action_needs_approval');
  }
  if (autonomy === 3 && bookingActions.length > 0) {
    const visits = input.client?.visits ?? 0;
    if (settings.regularsMinVisits !== undefined && (input.client?.status !== 'client' || visits < settings.regularsMinVisits)) {
      hold('new_client');
    }
  }
  if (autonomy >= 2) {
    if (input.services.some((s) => s.requiresApproval)) hold('service_requires_approval');
    const limit = settings.approvalAbovePrice;
    if (limit !== undefined && input.services.some((s) => (maxPrice(s) ?? 0) > limit)) hold('price_above_threshold');
  }

  if (reasons.length > 0 || ALWAYS_OWNER.includes(input.intent)) {
    return { route: { kind: 'approval', reasons }, notify: 'push', autonomy };
  }

  const random = input.random ?? Math.random;
  const delayMin = settings.humanPace ? 1 + Math.round(random() * 4) : settings.sendDelayMin;
  return { route: { kind: 'auto_send', delayMin }, notify: 'none', autonomy };
}
