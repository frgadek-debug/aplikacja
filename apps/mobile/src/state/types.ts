import type { LocalDate, Minutes, PlaceId, ServiceSpec, ClientPreferences } from '@terminai/core';
import type { BusinessSetup } from '@terminai/templates';

export type ChannelType = 'sms' | 'whatsapp' | 'messenger' | 'instagram' | 'email' | 'web_form';
export const CHANNELS: ChannelType[] = ['sms', 'whatsapp', 'messenger', 'instagram', 'email'];

export interface Stamp {
  date: LocalDate;
  minutes: Minutes;
}

export type EventKind = 'job' | 'visit' | 'block' | 'hold';

export interface CalendarEvent {
  id: string;
  date: LocalDate;
  start: Minutes;
  end: Minutes;
  kind: EventKind;
  title: string;
  detail: string;
  place: PlaceId;
  /** Owner is busy, but short visits can still be booked (e.g. drying day). */
  transparent?: boolean;
  /** For holds: why it is tentative. */
  holdNote?: 'awaiting_client' | 'moved' | 'request';
  tag?: string;
  /** Who the entry is for; reminders, thank-you notes and the day-off messages go to them. */
  client?: EventClient;
  /** For a day of a multi-day job. */
  jobId?: string;
  /** Reminder and confirmation (doc 5.8). Missing: nothing sent yet. */
  reminder?: ReminderState;
}

export interface EventClient {
  name: string;
  /** The conversation messages go to; a new SMS conversation is started when missing. */
  conversationId?: string;
}

/** sent: reminder out, no answer yet; resent: the second one too; confirmed: the client answered yes (or told the owner). */
export type ReminderState = 'sent' | 'resent' | 'confirmed';

/** A job spanning several working days, shown as a band over the week. */
export interface Job {
  id: string;
  title: string;
  days: LocalDate[];
  detail: string;
  nextStep?: string;
}

export type Intent = 'booking' | 'quote_request' | 'reschedule' | 'complaint' | 'price_question' | 'confirmation' | 'spam' | 'private';
export type ConversationStatus = 'needs_owner' | 'ai_replied' | 'owner_replied' | 'skipped';

export interface Message {
  author: 'client' | 'owner' | 'ai';
  text: string;
  at: Stamp;
}

export interface Conversation {
  id: string;
  clientName: string;
  initials: string;
  channel: ChannelType;
  /** Short note about the client shown under the name. */
  clientNote: string;
  status: ConversationStatus;
  intent: Intent;
  /** What the AI did on its own (from the AI log). */
  aiDid?: string;
  /** Finished visits or jobs; autopilot books on its own only for regulars. */
  visits: number;
  messages: Message[];
  /** The owner's note about this client for the AI ("prefers short messages", "gate code 1234"), doc 5.6. */
  aiNote?: string;
  /** What the conversation was before the owner marked the contact private, to restore it. */
  beforePrivate?: { status: ConversationStatus; intent: Intent; aiDid?: string; clientNote: string };
}

export type ProposalKind = 'inspection' | 'reschedule' | 'warranty_visit';

/** An AI draft waiting for the owner's decision (doc 5.4, approval queue). */
export interface PendingCase {
  id: string;
  conversationId: string;
  intent: Intent;
  summary: string;
  confidence: 'sure' | 'owner_only';
  /** Business reasoning written by the AI; the slot-specific part is generated from the engine. */
  rationale: string;
  proposal: {
    kind: ProposalKind;
    service: ServiceSpec;
    destination: PlaceId;
    /** Title and detail of the calendar entry created on approval. */
    title: string;
    detail: string;
    /** For reschedules: the event that moves. */
    moveEventId?: string;
    preferences?: ClientPreferences;
    /** Respect the "inspections after 15:00" rule. */
    inspectionWindows?: boolean;
  };
  /** Reply text with a {{slot}} placeholder for the chosen time. */
  draftTemplate: string;
  selected: number;
  editedText: string | null;
}

/**
 * Something a client sent through the public booking page (doc 5.9) that waits for the owner:
 * a time to confirm (held in the calendar meanwhile) or, for trades, a request for a quote.
 */
export interface BookingRequest {
  id: string;
  kind: 'booking' | 'quote';
  conversationId: string;
  clientName: string;
  /** Phone or e-mail, as the client typed it. */
  contact: string;
  serviceName: string;
  /** For bookings: the held time. */
  eventId?: string;
  date?: LocalDate;
  start?: Minutes;
  /** For quotes: what the client wrote, where, and when it would suit them. */
  description?: string;
  address?: string;
  when?: QuoteTiming;
}

export const QUOTE_TIMINGS = ['asap', 'this_week', 'next_week', 'flexible'] as const;
export type QuoteTiming = (typeof QUOTE_TIMINGS)[number];

export interface BookingPageSettings {
  enabled: boolean;
  /** Book straight into the calendar, or hold the time and ask the owner (the safer default). */
  instant: boolean;
}

export type Autonomy = 0 | 1 | 2 | 3;
export type ChannelMode = 'inherit' | Autonomy;

export type RuleId = 'quiet_hours' | 'price_ranges' | 'inspection_windows' | 'skip_private' | 'holding_reply' | 'complaints_to_owner';
export const RULES: { id: RuleId; locked?: boolean }[] = [
  { id: 'quiet_hours' },
  { id: 'price_ranges' },
  { id: 'inspection_windows' },
  { id: 'skip_private' },
  { id: 'holding_reply' },
  { id: 'complaints_to_owner', locked: true },
];

export interface StyleSettings {
  form: 'formal' | 'informal' | 'mirror';
  length: 'short' | 'normal' | 'detailed';
  emoji: 'never' | 'sparingly';
}

export interface ReminderSettings {
  /** Reminder with a request to confirm, 24 hours before (doc 5.8: on by default). */
  dayBefore: boolean;
  /** A second reminder 2 hours before, only when the client has not confirmed. */
  twoHours: boolean;
  /** Thank-you note after a finished visit or job, with the review link when there is one. */
  afterVisit: boolean;
  /** Link to the business's Google reviews. Every client gets the same note (Google forbids asking selectively). */
  reviewLink: string;
}

export interface Settings {
  autonomy: Autonomy;
  channelModes: Record<ChannelType, ChannelMode>;
  rules: Record<RuleId, boolean>;
  style: StyleSettings;
  /** Light AI marking on drafts the owner approves (doc 11.2: on by default, owner may turn it off). */
  draftDisclosure: boolean;
  trustAsked: boolean;
  bookingPage: BookingPageSettings;
  reminders: ReminderSettings;
  /** The owner's own ready answers, one tap away in every conversation. */
  quickReplies: string[];
}

export interface Place {
  id: string;
  label: string;
  /** Approximate coordinates, used by the demo travel estimator. */
  lat: number;
  lng: number;
}

export interface Business {
  name: string;
  ownerSignature: string;
  aiSignature: string;
}

/** The business the app runs for: set up from an industry template, or the demo tiler. */
export interface BusinessInfo extends BusinessSetup {
  demo: boolean;
}
