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
  holdNote?: 'awaiting_client' | 'moved';
  tag?: string;
}

/** A job spanning several working days, shown as a band over the week. */
export interface Job {
  id: string;
  title: string;
  days: LocalDate[];
  detail: string;
  nextStep?: string;
}

export type Intent = 'quote_request' | 'reschedule' | 'complaint' | 'price_question' | 'confirmation' | 'spam' | 'private';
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

export interface Settings {
  autonomy: Autonomy;
  channelModes: Record<ChannelType, ChannelMode>;
  rules: Record<RuleId, boolean>;
  style: StyleSettings;
  /** Light AI marking on drafts the owner approves (doc 11.2: on by default, owner may turn it off). */
  draftDisclosure: boolean;
  trustAsked: boolean;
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
