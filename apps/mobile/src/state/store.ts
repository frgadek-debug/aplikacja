import { create } from 'zustand';
import type { LocalDate, Minutes, Slot } from '@terminai/core';
import i18n from '../i18n';
import * as demo from '../data/demo';
import { slotPhrase } from '../i18n/format';
import type { BusinessSetup } from '@terminai/templates';
import type {
  Autonomy,
  BookingPageSettings,
  BookingRequest,
  BusinessInfo,
  CalendarEvent,
  ChannelMode,
  ChannelType,
  Conversation,
  Job,
  PendingCase,
  QuoteTiming,
  RuleId,
  Settings,
  StyleSettings,
} from './types';
import { conflicts, publicStartTimes, visitEvent } from './booking';
import { wallClock, type Clock } from './scheduling';

/** Everything that an undo restores. */
interface Data {
  business: BusinessInfo;
  events: CalendarEvent[];
  jobs: Job[];
  conversations: Conversation[];
  cases: PendingCase[];
  /** Requests from the public booking page waiting for the owner. */
  requests: BookingRequest[];
  settings: Settings;
}

export interface BookingInput {
  serviceId: string;
  date: LocalDate;
  start: Minutes;
  clientName: string;
  contact: string;
  note: string;
}

export interface QuoteInput {
  serviceId?: string;
  description: string;
  address: string;
  when: QuoteTiming;
  clientName: string;
  contact: string;
}

interface AppState extends Data {
  /** First launch shows the welcome and setup screens (no backend yet, so every launch is first). */
  phase: 'welcome' | 'app';
  clock: Clock;
  /** Snapshot taken before the last undoable action. */
  undoSnapshot: Data | null;

  selectSlot(caseId: string, index: number): void;
  setDraftText(caseId: string, text: string | null): void;
  approveCase(caseId: string, slot: Slot): void;
  rejectCase(caseId: string, reason: string): void;
  sendOwnerMessage(conversationId: string, text: string): void;
  /** A client books on the public page: held for the owner, or booked straight away if the owner allows it. */
  submitBooking(input: BookingInput): 'requested' | 'booked' | 'taken' | 'closed';
  /** A client asks for a quote on the public page (trades). */
  submitQuote(input: QuoteInput): 'sent' | 'closed';
  /** The owner confirms a held time: it becomes a visit and the client gets a confirmation. */
  confirmRequest(id: string): void;
  /** The owner wants another time: the hold is released and the conversation stays open. */
  releaseRequest(id: string): void;
  setBookingPage(patch: Partial<BookingPageSettings>): void;
  /** Adds a visit or blocked time the owner entered. Returns the entries it would clash with; nothing is added then. */
  addEvent(event: CalendarEvent): CalendarEvent[];
  undo(): boolean;
  clearUndo(): void;

  setAutonomy(level: Autonomy): void;
  setChannelMode(channel: ChannelType, mode: ChannelMode): void;
  toggleRule(rule: RuleId): void;
  setStyle(patch: Partial<StyleSettings>): void;
  setDraftDisclosure(on: boolean): void;
  answerTrust(enable: boolean): void;
  resetDemo(): void;
  /** Back to the welcome screen, to pick the demo or set up a business again. */
  restart(): void;
  /** Start with the demo tiler and his overnight messages. */
  startDemo(): void;
  /** Start an empty business from the setup screens. */
  startOwnBusiness(setup: BusinessSetup, autonomy: Autonomy): void;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function seed(): Data {
  return clone({
    business: demo.demoBusiness(),
    events: demo.events,
    jobs: demo.jobs,
    conversations: demo.conversations,
    cases: demo.cases,
    requests: [],
    settings: demo.settings,
  });
}

/** The app's switches for a new business: drafts, all channels follow the global level. */
export function settingsForNewBusiness(setup: BusinessSetup, autonomy: Autonomy): Settings {
  return {
    autonomy,
    channelModes: { sms: 'inherit', whatsapp: 'inherit', messenger: 'inherit', instagram: 'inherit', email: 'inherit', web_form: 'inherit' },
    rules: {
      quiet_hours: true,
      price_ranges: true,
      inspection_windows: !!setup.booking.windowsByTag.inspection,
      skip_private: true,
      holding_reply: false,
      complaints_to_owner: true,
    },
    style: { form: 'formal', length: 'normal', emoji: 'never' },
    draftDisclosure: true,
    // No history yet, so there is nothing to base the trust question on.
    trustAsked: true,
    bookingPage: { enabled: true, instant: false },
  };
}

/**
 * The reply text for a case with the chosen slot filled in (unless the owner rewrote it). Approved
 * drafts carry the light AI marking unless the owner switched it off (doc 11.2).
 */
export function draftText(c: PendingCase, slot: Slot | undefined, draftDisclosure = true, business: BusinessInfo = demo.demoBusiness()): string {
  if (c.editedText !== null) return c.editedText;
  const when = slot ? slotPhrase(slot.date, slot.start) : '…';
  const signature = draftDisclosure ? business.profile.aiSignature : business.profile.ownerSignature;
  return c.draftTemplate.replace('{{slot}}', when).replace('{{signature}}', signature);
}

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '?';

let webSeq = 0;

/** A conversation started on the public booking page (channel "web_form"). */
function webConversation(name: string, contact: string, intent: Conversation['intent'], status: Conversation['status'], messages: Conversation['messages']): Conversation {
  return {
    id: `web-${Date.now().toString(36)}-${(webSeq++).toString(36)}`,
    clientName: name.trim(),
    initials: initialsOf(name),
    channel: 'web_form',
    clientNote: i18n.t('booking.clientNote', { contact: contact.trim() }),
    status,
    intent,
    visits: 0,
    messages,
  };
}

export const useApp = create<AppState>()((set, get) => {
  const snapshot = (): Data => {
    const { business, events, jobs, conversations, cases, requests, settings } = get();
    return clone({ business, events, jobs, conversations, cases, requests, settings });
  };

  const updateCase = (id: string, patch: Partial<PendingCase>) =>
    set((s) => ({ cases: s.cases.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));

  return {
    ...seed(),
    phase: 'welcome',
    clock: demo.DEMO_NOW,
    undoSnapshot: null,

    selectSlot: (caseId, index) => updateCase(caseId, { selected: index }),
    setDraftText: (caseId, text) => updateCase(caseId, { editedText: text }),

    approveCase: (caseId, slot) => {
      const s = get();
      const c = s.cases.find((x) => x.id === caseId);
      if (!c) return;
      const undoSnapshot = snapshot();
      const text = draftText(c, slot, s.settings.draftDisclosure, s.business);
      const p = c.proposal;
      const hold: Partial<CalendarEvent> = { date: slot.date, start: slot.start, end: slot.end, kind: 'hold' };
      const events = p.moveEventId
        ? s.events.map((e) => (e.id === p.moveEventId ? { ...e, ...hold, holdNote: 'moved' as const } : e))
        : [
            ...s.events,
            {
              id: `hold-${c.id}`,
              title: p.title,
              detail: p.detail,
              place: p.destination,
              tag: p.service.tag,
              holdNote: 'awaiting_client' as const,
              ...(hold as Pick<CalendarEvent, 'date' | 'start' | 'end' | 'kind'>),
            },
          ];
      set({
        undoSnapshot,
        events,
        cases: s.cases.filter((x) => x.id !== caseId),
        conversations: s.conversations.map((v) =>
          v.id === c.conversationId
            ? { ...v, status: 'owner_replied', messages: [...v.messages, { author: 'owner', text, at: { date: s.clock.date, minutes: s.clock.minutes } }] }
            : v,
        ),
      });
    },

    rejectCase: (caseId) => {
      // The reason is sent to the AI feedback log once the backend exists (ai_drafts.reject_reason).
      set((s) => ({ undoSnapshot: snapshot(), cases: s.cases.filter((c) => c.id !== caseId) }));
    },

    sendOwnerMessage: (conversationId, text) => {
      const s = get();
      set({
        undoSnapshot: snapshot(),
        cases: s.cases.filter((c) => c.conversationId !== conversationId),
        // Answering a quote request settles it; a held time still waits for "confirm" or "another time".
        requests: s.requests.filter((r) => r.kind !== 'quote' || r.conversationId !== conversationId),
        conversations: s.conversations.map((v) =>
          v.id === conversationId
            ? { ...v, status: 'owner_replied', messages: [...v.messages, { author: 'owner', text, at: { date: s.clock.date, minutes: s.clock.minutes } }] }
            : v,
        ),
      });
    },

    submitBooking: (input) => {
      const s = get();
      const service = s.business.profile.services.find((x) => x.id === input.serviceId);
      if (!s.settings.bookingPage.enabled || !service) return 'closed';
      if (!publicStartTimes(input.date, service, s.events, s.business, s.settings, s.clock).includes(input.start)) return 'taken';
      const instant = s.settings.bookingPage.instant;
      const at = { date: s.clock.date, minutes: s.clock.minutes };
      const when = slotPhrase(input.date, input.start);
      const visit = visitEvent({ date: input.date, start: input.start, service, clientName: input.clientName, phone: input.contact, phoneLabel: '' });
      const event: CalendarEvent = instant ? visit : { ...visit, kind: 'hold', holdNote: 'request' };
      const note = input.note.trim() ? i18n.t('booking.noteLine', { note: input.note.trim() }) : '';
      const conversation = webConversation(input.clientName, input.contact, 'booking', instant ? 'ai_replied' : 'needs_owner', [
        { author: 'client', text: i18n.t(instant ? 'booking.clientMessageInstant' : 'booking.clientMessage', { service: service.name, when }) + note, at },
        ...(instant
          ? [{ author: 'ai' as const, text: `${i18n.t('booking.instantConfirmation', { service: service.name, when })}\n\n${s.business.profile.aiSignature}`, at }]
          : []),
      ]);
      if (instant) conversation.aiDid = i18n.t('booking.aiDidInstant');
      const request: BookingRequest = {
        id: `req-${conversation.id}`,
        kind: 'booking',
        conversationId: conversation.id,
        clientName: input.clientName.trim(),
        contact: input.contact.trim(),
        serviceName: service.name,
        eventId: event.id,
        date: input.date,
        start: input.start,
      };
      // A client's booking is not the owner's action, so it cannot be undone from the owner's toast.
      set({
        undoSnapshot: null,
        events: [...s.events, event],
        conversations: [conversation, ...s.conversations],
        requests: instant ? s.requests : [...s.requests, request],
      });
      return instant ? 'booked' : 'requested';
    },

    submitQuote: (input) => {
      const s = get();
      if (!s.settings.bookingPage.enabled) return 'closed';
      const service = s.business.profile.services.find((x) => x.id === input.serviceId);
      const at = { date: s.clock.date, minutes: s.clock.minutes };
      const text = i18n.t('booking.clientQuote', {
        service: service ? ` (${service.name})` : '',
        description: input.description.trim(),
        address: input.address.trim() || '–',
        when: i18n.t(`booking.timings.${input.when}`).toLocaleLowerCase('pl'),
      });
      const conversation = webConversation(input.clientName, input.contact, 'quote_request', 'needs_owner', [{ author: 'client', text, at }]);
      const request: BookingRequest = {
        id: `req-${conversation.id}`,
        kind: 'quote',
        conversationId: conversation.id,
        clientName: input.clientName.trim(),
        contact: input.contact.trim(),
        serviceName: service?.name ?? '',
        description: input.description.trim(),
        address: input.address.trim(),
        when: input.when,
      };
      set({ undoSnapshot: null, conversations: [conversation, ...s.conversations], requests: [...s.requests, request] });
      return 'sent';
    },

    confirmRequest: (id) => {
      const s = get();
      const r = s.requests.find((x) => x.id === id);
      if (!r || r.kind !== 'booking' || !r.date || r.start === undefined) return;
      const when = slotPhrase(r.date, r.start);
      const text = `${i18n.t('booking.confirmation', { service: r.serviceName, when })}\n\n${s.business.profile.ownerSignature}`;
      set({
        undoSnapshot: snapshot(),
        events: s.events.map((e) => (e.id === r.eventId ? { ...e, kind: 'visit', holdNote: undefined } : e)),
        requests: s.requests.filter((x) => x.id !== id),
        conversations: s.conversations.map((v) =>
          v.id === r.conversationId
            ? { ...v, status: 'owner_replied', messages: [...v.messages, { author: 'owner', text, at: { date: s.clock.date, minutes: s.clock.minutes } }] }
            : v,
        ),
      });
    },

    releaseRequest: (id) => {
      const s = get();
      const r = s.requests.find((x) => x.id === id);
      if (!r) return;
      set({
        undoSnapshot: snapshot(),
        events: s.events.filter((e) => e.id !== r.eventId),
        requests: s.requests.filter((x) => x.id !== id),
      });
    },

    setBookingPage: (patch) => set((s) => ({ settings: { ...s.settings, bookingPage: { ...s.settings.bookingPage, ...patch } } })),

    addEvent: (event) => {
      const s = get();
      const clash = conflicts(s.events, event.date, event);
      if (clash.length) return clash;
      set({ undoSnapshot: snapshot(), events: [...s.events, event] });
      return [];
    },

    undo: () => {
      const snap = get().undoSnapshot;
      if (!snap) return false;
      set({ ...snap, undoSnapshot: null });
      return true;
    },
    clearUndo: () => set({ undoSnapshot: null }),

    setAutonomy: (level) => set((s) => ({ settings: { ...s.settings, autonomy: level } })),
    setChannelMode: (channel, mode) =>
      set((s) => ({ settings: { ...s.settings, channelModes: { ...s.settings.channelModes, [channel]: mode } } })),
    toggleRule: (rule) =>
      set((s) => (rule === 'complaints_to_owner' ? s : { settings: { ...s.settings, rules: { ...s.settings.rules, [rule]: !s.settings.rules[rule] } } })),
    setStyle: (patch) => set((s) => ({ settings: { ...s.settings, style: { ...s.settings.style, ...patch } } })),
    setDraftDisclosure: (on) => set((s) => ({ settings: { ...s.settings, draftDisclosure: on } })),
    answerTrust: (enable) =>
      set((s) => ({
        settings: { ...s.settings, trustAsked: true, autonomy: enable ? (Math.max(s.settings.autonomy, 2) as Autonomy) : s.settings.autonomy },
      })),
    resetDemo: () => set({ ...seed(), clock: demo.DEMO_NOW, undoSnapshot: null }),
    restart: () => set({ ...seed(), clock: demo.DEMO_NOW, undoSnapshot: null, phase: 'welcome' }),
    startDemo: () => set({ ...seed(), clock: demo.DEMO_NOW, undoSnapshot: null, phase: 'app' }),
    startOwnBusiness: (setup, autonomy) =>
      set({
        business: { ...clone(setup), demo: false },
        events: [],
        jobs: [],
        conversations: [],
        cases: [],
        requests: [],
        settings: settingsForNewBusiness(setup, autonomy),
        clock: wallClock(),
        undoSnapshot: null,
        phase: 'app',
      }),
  };
});
