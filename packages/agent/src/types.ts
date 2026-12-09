/**
 * Domain types for the AI agent (context doc, section 5.3).
 *
 * The agent works on a snapshot of one business and one conversation. It never receives other
 * clients' data (doc 9.4, 9.5): the orchestrator builds the snapshot from the conversation id, not
 * from anything the model says.
 */
import type { LocalDate, Minutes, Slot, Weekday, TimeOfDay } from '@terminai/core';

export type ChannelType = 'sms' | 'email' | 'whatsapp' | 'messenger' | 'instagram' | 'web_form';

/** Meta channels only allow free-form replies within 24 hours of the client's last message (doc 8). */
export const WINDOWED_CHANNELS: readonly ChannelType[] = ['whatsapp', 'messenger', 'instagram'];

/** 0 = off, 1 = drafts (default), 2 = semi-automatic, 3 = autopilot within rules (doc 5.3.4). */
export type Autonomy = 0 | 1 | 2 | 3;

export const INTENTS = [
  'booking',
  'reschedule',
  'cancellation',
  'confirmation',
  'quote_request',
  'price_question',
  'info_question',
  'complaint',
  'urgent',
  'human_request',
  'bot_question',
  'thanks',
  'spam',
  'other',
] as const;
export type Intent = (typeof INTENTS)[number];

export type Urgency = 'low' | 'normal' | 'high';

export type Industry = 'beauty' | 'trades' | 'vet' | 'general';

/** Who sent the message, decided by code before any model call (pipeline step 3). */
export type ContactStatus = 'client' | 'new' | 'private' | 'blocked';

export interface PriceSpec {
  type: 'fixed' | 'from' | 'range' | 'quote' | 'free';
  min?: number;
  max?: number;
  /** Shown after the amount, e.g. "m²" for "120 zł/m²". */
  unit?: string;
}

export interface AgentService {
  id: string;
  name: string;
  durationMin: Minutes;
  onSite: boolean;
  price: PriceSpec;
  /** Always needs the owner's approval, whatever the autonomy level. */
  requiresApproval?: boolean;
  /** Free-form tag shared with the availability engine (e.g. "inspection"). */
  tag?: string;
  /** Notes for the AI written by the owner, e.g. "always propose an inspection first". */
  aiNotes?: string;
}

export interface FaqEntry {
  question: string;
  answer: string;
}

export interface StyleGuide {
  form: 'formal' | 'informal' | 'mirror';
  length: 'short' | 'normal' | 'detailed';
  emoji: 'never' | 'sparingly' | 'freely';
  /** Words and topics the AI must avoid (doc 5.3.6). */
  forbiddenPhrases: string[];
  /** A few of the owner's real replies; the model imitates their style. */
  examples: string[];
}

export interface BusinessProfile {
  id: string;
  name: string;
  industry: Industry;
  /** "Marek Wójcik, Wójcik Płytki" */
  ownerSignature: string;
  /** "Asystent AI firmy Wójcik Płytki". Must say AI and on whose behalf (doc 11.2). */
  aiSignature: string;
  address?: string;
  /** Opening hours or availability in words, for the knowledge base. */
  hoursText?: string;
  phone?: string;
  website?: string;
  /** What the client gets immediately in an emergency (doc 5.3.8), e.g. a phone number. */
  emergencyInstruction?: string;
  /**
   * Words that always mean an emergency in this trade ("zalało", "nie oddycha"). Matched by code,
   * so an emergency is escalated even if the model misreads it (doc 5.3.8).
   */
  urgentKeywords?: string[];
  /**
   * Health topics (vets, physiotherapists): the AI never answers them on its own and does no
   * triage; they always go to a person (doc 11.2, hard-coded escalation).
   */
  clinicalKeywords?: string[];
  /** What the AI should ask before booking or quoting, from the industry template (doc 6). */
  questionsToAsk?: string[];
  services: AgentService[];
  faq: FaqEntry[];
  style: StyleGuide;
}

export interface Appointment {
  id: string;
  serviceId: string;
  date: LocalDate;
  start: Minutes;
  end: Minutes;
  status: 'tentative' | 'confirmed';
}

/** The card of the client in this conversation, and only this client (doc 5.3.3). */
export interface ClientCard {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  status: ContactStatus;
  /** Contact groups such as "family" or "friends" (doc 5.3.5). */
  groups: string[];
  visits: number;
  notesForAi?: string;
  upcoming: Appointment[];
}

export interface ConversationMessage {
  id: string;
  author: 'client' | 'owner' | 'ai';
  text: string;
  /** Epoch milliseconds. */
  at: number;
}

export interface InboundMessage {
  /** The channel's own id; makes webhook retries idempotent (doc 9.4). */
  externalId: string;
  conversationId: string;
  channel: ChannelType;
  text: string;
  /** Epoch milliseconds. */
  receivedAt: number;
  attachments?: { kind: 'image' | 'file' | 'link'; name: string }[];
}

export interface QuietHours {
  /** Minutes since midnight; a range that crosses midnight is allowed (21:00 → 7:00). */
  from: Minutes;
  to: Minutes;
  /** Whole days without automatic replies, e.g. Sunday. */
  days: Weekday[];
}

/** The owner's AI settings (doc 5.3.4–5.3.9). Hard limits are not settings; they live in code. */
export interface AgentSettings {
  autonomy: Autonomy;
  /** Missing = follow the business-wide level. */
  channelAutonomy: Partial<Record<ChannelType, Autonomy>>;
  /** Raised or lowered per type of case, e.g. "answer availability questions on your own". */
  intentAutonomy: Partial<Record<Intent, Autonomy>>;
  quietHours?: QuietHours;
  /** At level 3, book on its own only for clients with at least this many visits. */
  regularsMinVisits?: number;
  /** Services priced above this always need approval. */
  approvalAbovePrice?: number;
  /** Booking lead time, also passed to the availability engine. */
  minLeadMin: Minutes;
  /** Contacts in these groups are skipped entirely. */
  skipGroups: string[];
  /** Outgoing delay for automatic messages, in minutes (doc 5.3.9, default 2). */
  sendDelayMin: number;
  /** Random 1–5 minute delay instead of a fixed one. */
  humanPace: boolean;
  /** Light AI marking on approved drafts at level 1 (doc 11.2, on by default). */
  draftDisclosure: boolean;
  /** Most AI messages one client may get in an hour (doc 9.4). */
  maxAiMessagesPerHour: number;
  /** Below this confidence the AI does not guess and asks the owner (doc 5.3.7). */
  minConfidence: number;
  /** How long an offered slot stays on hold (doc 5.3.1). */
  holdTtlMin: number;
  /** If a draft waits this long, send the fixed "we will get back to you" message (doc 5.3.5). */
  holdingReplyAfterMin?: number;
}

export const DEFAULT_SETTINGS: AgentSettings = {
  autonomy: 1,
  channelAutonomy: {},
  intentAutonomy: {},
  quietHours: { from: 21 * 60, to: 7 * 60, days: [0] },
  regularsMinVisits: 3,
  minLeadMin: 12 * 60,
  skipGroups: ['family', 'friends'],
  sendDelayMin: 2,
  humanPace: false,
  draftDisclosure: true,
  maxAiMessagesPerHour: 4,
  minConfidence: 0.7,
  holdTtlMin: 120,
};

/** A slot the engine found, with a short id the model can refer to ("S1"). */
export interface OfferedSlot extends Slot {
  id: string;
  serviceId: string;
}

export interface TimePreference {
  dateFrom?: LocalDate;
  dateTo?: LocalDate;
  weekdays?: Weekday[];
  timeOfDay?: TimeOfDay[];
}
