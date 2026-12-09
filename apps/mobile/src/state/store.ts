import { create } from 'zustand';
import type { Slot } from '@terminai/core';
import * as demo from '../data/demo';
import { slotPhrase } from '../i18n/format';
import type {
  Autonomy,
  CalendarEvent,
  ChannelMode,
  ChannelType,
  Conversation,
  PendingCase,
  RuleId,
  Settings,
  StyleSettings,
} from './types';
import type { Clock } from './scheduling';

/** Everything that an undo restores. */
interface Data {
  events: CalendarEvent[];
  conversations: Conversation[];
  cases: PendingCase[];
  settings: Settings;
}

interface AppState extends Data {
  clock: Clock;
  /** Snapshot taken before the last undoable action. */
  undoSnapshot: Data | null;

  selectSlot(caseId: string, index: number): void;
  setDraftText(caseId: string, text: string | null): void;
  approveCase(caseId: string, slot: Slot): void;
  rejectCase(caseId: string, reason: string): void;
  sendOwnerMessage(conversationId: string, text: string): void;
  undo(): boolean;
  clearUndo(): void;

  setAutonomy(level: Autonomy): void;
  setChannelMode(channel: ChannelType, mode: ChannelMode): void;
  toggleRule(rule: RuleId): void;
  setStyle(patch: Partial<StyleSettings>): void;
  setDraftDisclosure(on: boolean): void;
  answerTrust(enable: boolean): void;
  resetDemo(): void;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function seed(): Data {
  return clone({ events: demo.events, conversations: demo.conversations, cases: demo.cases, settings: demo.settings });
}

/**
 * The reply text for a case with the chosen slot filled in (unless the owner rewrote it). Approved
 * drafts carry the light AI marking unless the owner switched it off (doc 11.2).
 */
export function draftText(c: PendingCase, slot: Slot | undefined, draftDisclosure = true): string {
  if (c.editedText !== null) return c.editedText;
  const when = slot ? slotPhrase(slot.date, slot.start) : '…';
  const signature = draftDisclosure ? demo.business.aiSignature : demo.business.ownerSignature;
  return c.draftTemplate.replace('{{slot}}', when).replace('{{signature}}', signature);
}

export const useApp = create<AppState>()((set, get) => {
  const snapshot = (): Data => {
    const { events, conversations, cases, settings } = get();
    return clone({ events, conversations, cases, settings });
  };

  const updateCase = (id: string, patch: Partial<PendingCase>) =>
    set((s) => ({ cases: s.cases.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));

  return {
    ...seed(),
    clock: demo.DEMO_NOW,
    undoSnapshot: null,

    selectSlot: (caseId, index) => updateCase(caseId, { selected: index }),
    setDraftText: (caseId, text) => updateCase(caseId, { editedText: text }),

    approveCase: (caseId, slot) => {
      const s = get();
      const c = s.cases.find((x) => x.id === caseId);
      if (!c) return;
      const undoSnapshot = snapshot();
      const text = draftText(c, slot, s.settings.draftDisclosure);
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
    resetDemo: () => set({ ...seed(), undoSnapshot: null }),
  };
});
