import { create } from 'zustand';
import type { Slot } from '@terminai/core';
import * as demo from '../data/demo';
import { slotPhrase } from '../i18n/format';
import type { BusinessSetup } from '@terminai/templates';
import type {
  Autonomy,
  BusinessInfo,
  CalendarEvent,
  ChannelMode,
  ChannelType,
  Conversation,
  Job,
  PendingCase,
  RuleId,
  Settings,
  StyleSettings,
} from './types';
import { conflicts } from './booking';
import { wallClock, type Clock } from './scheduling';

/** Everything that an undo restores. */
interface Data {
  business: BusinessInfo;
  events: CalendarEvent[];
  jobs: Job[];
  conversations: Conversation[];
  cases: PendingCase[];
  settings: Settings;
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

export const useApp = create<AppState>()((set, get) => {
  const snapshot = (): Data => {
    const { business, events, jobs, conversations, cases, settings } = get();
    return clone({ business, events, jobs, conversations, cases, settings });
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
        conversations: s.conversations.map((v) =>
          v.id === conversationId
            ? { ...v, status: 'owner_replied', messages: [...v.messages, { author: 'owner', text, at: { date: s.clock.date, minutes: s.clock.minutes } }] }
            : v,
        ),
      });
    },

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
        settings: settingsForNewBusiness(setup, autonomy),
        clock: wallClock(),
        undoSnapshot: null,
        phase: 'app',
      }),
  };
});
