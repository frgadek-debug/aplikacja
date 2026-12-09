import { beforeEach, describe, expect, it } from 'vitest';
import '../../i18n';
import { caseDecision, checkText, type CaseInput } from '../agent';
import { slotsForCase } from '../scheduling';
import { draftText, useApp } from '../store';

const state = () => useApp.getState();

function input(id: string, text?: string): CaseInput {
  const s = state();
  const c = s.cases.find((x) => x.id === id)!;
  const slots = slotsForCase(c, s.events, s.settings, s.clock, s.business);
  const selected = slots[c.selected];
  return {
    business: s.business,
    c,
    conversation: s.conversations.find((v) => v.id === c.conversationId)!,
    conversations: s.conversations,
    settings: s.settings,
    slots,
    selected,
    text: text ?? draftText(c, selected, s.settings.draftDisclosure),
  };
}

beforeEach(() => state().resetDemo());

describe('why a demo case waits for the owner', () => {
  it('explains each case with the decision engine', () => {
    // Semi-automatic (level 2). Joanna wrote at 21:14, in quiet hours.
    expect(caseDecision(input('jw')).route).toEqual({ kind: 'approval', reasons: ['quiet_hours'] });
    // A reschedule needs approval at level 2, and 6:52 is still quiet hours.
    expect(caseDecision(input('tk')).route).toEqual({ kind: 'approval', reasons: ['quiet_hours', 'action_needs_approval'] });
    expect(caseDecision(input('kz')).route).toEqual({ kind: 'approval', reasons: ['complaint_locked'] });
  });

  it('follows the owner’s switches', () => {
    state().toggleRule('quiet_hours');
    expect(caseDecision(input('jw')).route.kind).toBe('auto_send');
    state().setAutonomy(1);
    expect(caseDecision(input('jw')).route).toEqual({ kind: 'approval', reasons: ['drafts_mode'] });
    state().setChannelMode('sms', 3);
    expect(caseDecision(input('jw')).route).toEqual({ kind: 'auto_send', delayMin: 2 });
  });
});

describe('checking the owner’s edits', () => {
  it('passes the demo drafts', () => {
    for (const id of ['jw', 'tk', 'kz']) expect(checkText(input(id))).toEqual([]);
  });

  it('flags prices off the price list, unconfirmed times and other clients', () => {
    const codes = checkText(input('jw', 'Zrobię to za 2500 zł, mogę o 18:00, jak u pana Kamińskiego.')).map((i) => i.code);
    expect(codes).toEqual(['unlisted_price', 'unconfirmed_time', 'other_client_data']);
  });
});
