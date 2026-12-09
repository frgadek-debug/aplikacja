import { parseTime } from '@terminai/core';
import { describe, expect, it } from 'vitest';
import { contactSkip, decide, effectiveAutonomy, inQuietHours, type DecisionInput } from '../policy';
import { DEFAULT_SETTINGS, type AgentSettings } from '../types';
import type { ValidAction } from '../validate';
import { anna, business, NOW } from './fixtures';

const inspection = business.services[0]!;
const bathroom = business.services[1]!;
const grout = business.services[2]!;

function input(over: Partial<DecisionInput> = {}, settings: Partial<AgentSettings> = {}): DecisionInput {
  return {
    settings: { ...DEFAULT_SETTINGS, ...settings },
    channel: 'sms',
    client: anna,
    intent: 'info_question',
    urgency: 'normal',
    confidence: 0.9,
    reply: 'Działamy w Warszawie i okolicach.',
    actions: [],
    services: [],
    issues: [],
    signals: [],
    now: NOW,
    aiMessagesLastHour: 0,
    automatedSender: false,
    windowOpen: true,
    hasEmergencyText: true,
    random: () => 0.5,
    ...over,
  };
}

const route = (over: Partial<DecisionInput> = {}, settings: Partial<AgentSettings> = {}) => decide(input(over, settings)).route;
const booking: ValidAction = {
  type: 'propose_booking',
  slot: { id: 'S1', serviceId: 'grout', date: '2026-12-10', start: 900, end: 1140, score: 0, context: { kind: 'open' } },
  service: grout,
};

describe('effectiveAutonomy', () => {
  it('uses the global level unless a channel or intent overrides it, and the more careful override wins', () => {
    const s = { ...DEFAULT_SETTINGS, autonomy: 2 as const };
    expect(effectiveAutonomy(s, 'sms', 'booking')).toBe(2);
    expect(effectiveAutonomy({ ...s, channelAutonomy: { sms: 1 } }, 'sms', 'booking')).toBe(1);
    expect(effectiveAutonomy({ ...s, channelAutonomy: { sms: 1 } }, 'messenger', 'booking')).toBe(2);
    expect(effectiveAutonomy({ ...s, intentAutonomy: { info_question: 3 } }, 'sms', 'info_question')).toBe(3);
    expect(effectiveAutonomy({ ...s, channelAutonomy: { sms: 1 }, intentAutonomy: { info_question: 3 } }, 'sms', 'info_question')).toBe(1);
  });
});

describe('inQuietHours', () => {
  const q = { from: parseTime('21:00'), to: parseTime('07:00'), days: [0 as const] };
  const at = (date: string, hhmm: string) => ({ date, minutes: parseTime(hhmm), epochMs: 0 });
  it('handles ranges across midnight and whole days', () => {
    expect(inQuietHours(q, at('2026-12-08', '22:30'))).toBe(true);
    expect(inQuietHours(q, at('2026-12-08', '06:59'))).toBe(true);
    expect(inQuietHours(q, at('2026-12-08', '07:00'))).toBe(false);
    expect(inQuietHours(q, at('2026-12-13', '12:00'))).toBe(true); // Sunday
    expect(inQuietHours(undefined, at('2026-12-13', '12:00'))).toBe(false);
  });
});

describe('contactSkip', () => {
  it('skips private, blocked and excluded groups', () => {
    expect(contactSkip({ ...anna, status: 'private' }, DEFAULT_SETTINGS)).toBe('private_contact');
    expect(contactSkip({ ...anna, status: 'blocked' }, DEFAULT_SETTINGS)).toBe('blocked_contact');
    expect(contactSkip({ ...anna, groups: ['family'] }, DEFAULT_SETTINGS)).toBe('skipped_group');
    expect(contactSkip(anna, DEFAULT_SETTINGS)).toBeNull();
    expect(contactSkip(null, DEFAULT_SETTINGS)).toBeNull();
  });
});

describe('decide', () => {
  it('level 1 (default) always asks the owner', () => {
    expect(route()).toEqual({ kind: 'approval', reasons: ['drafts_mode'] });
  });

  it('level 0 only files the message', () => {
    expect(decide(input({}, { autonomy: 0 }))).toMatchObject({ route: { kind: 'inbox_only' }, notify: 'silent' });
  });

  it('level 2 sends safe replies on its own after the outbox delay', () => {
    expect(route({}, { autonomy: 2 })).toEqual({ kind: 'auto_send', delayMin: 2 });
    expect(route({ intent: 'booking', services: [inspection] }, { autonomy: 2 })).toEqual({ kind: 'auto_send', delayMin: 2 });
    expect(route({}, { autonomy: 2, humanPace: true })).toEqual({ kind: 'auto_send', delayMin: 3 });
  });

  it('level 2 leaves bookings, reschedules and cancellations to the owner', () => {
    expect(route({ intent: 'confirmation', actions: [booking], services: [grout] }, { autonomy: 2 })).toEqual({
      kind: 'approval',
      reasons: ['action_needs_approval'],
    });
  });

  it('level 3 books regulars on its own, new clients only with approval', () => {
    const regular = { ...anna, visits: 5 };
    expect(route({ intent: 'confirmation', actions: [booking], services: [grout], client: regular }, { autonomy: 3 }).kind).toBe('auto_send');
    expect(route({ intent: 'confirmation', actions: [booking], services: [grout] }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['new_client'] });
  });

  it('respects services that always need approval and the price threshold', () => {
    expect(route({ intent: 'booking', services: [bathroom] }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['service_requires_approval'] });
    expect(route({ intent: 'booking', services: [grout] }, { autonomy: 3, approvalAbovePrice: 500 })).toEqual({
      kind: 'approval',
      reasons: ['price_above_threshold'],
    });
  });

  it('never sends complaints, unclear cases or requests for a person on its own', () => {
    expect(route({ intent: 'complaint' }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['complaint_locked'] });
    expect(route({ intent: 'other' }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['unclear_case'] });
    expect(route({ intent: 'human_request' }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['human_requested'] });
  });

  it('holds back on low confidence, failed checks, manipulation and escalation requests', () => {
    expect(route({ confidence: 0.5 }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['low_confidence'] });
    expect(route({ issues: [{ code: 'unlisted_price', severity: 'block', detail: '' }] }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['draft_blocked'] });
    expect(route({ issues: [{ code: 'long_message', severity: 'warn', detail: '' }] }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['needs_review'] });
    expect(route({ signals: ['override_instructions'] }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['suspected_manipulation'] });
    expect(route({ actions: [{ type: 'escalate', reason: 'x', urgency: 'normal' }] }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['escalation_requested'] });
    expect(route({ reply: '' }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['empty_reply'] });
  });

  it('does not send automatically in quiet hours, over the rate limit, to bots or outside the channel window', () => {
    const night = { date: '2026-12-08', minutes: parseTime('22:15'), epochMs: NOW.epochMs };
    expect(route({ now: night }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['quiet_hours'] });
    expect(route({ aiMessagesLastHour: 4 }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['rate_limited'] });
    expect(route({ automatedSender: true }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['automated_sender'] });
    expect(route({ windowOpen: false, channel: 'messenger' }, { autonomy: 3 })).toEqual({ kind: 'approval', reasons: ['channel_window_closed'] });
  });

  it('escalates emergencies with sound and sends the owner-written emergency text from level 1', () => {
    expect(decide(input({ intent: 'urgent', urgency: 'high' }))).toMatchObject({ route: { kind: 'escalate', sendEmergencyText: true }, notify: 'urgent' });
    expect(decide(input({ urgency: 'high' }, { autonomy: 0 }))).toMatchObject({ route: { kind: 'escalate', sendEmergencyText: false } });
    expect(decide(input({ intent: 'urgent', hasEmergencyText: false }))).toMatchObject({ route: { kind: 'escalate', sendEmergencyText: false } });
  });

  it('skips spam and private contacts without notifying', () => {
    expect(decide(input({ intent: 'spam' }, { autonomy: 3 }))).toMatchObject({ route: { kind: 'skip', reason: 'spam' }, notify: 'none' });
    expect(route({ client: { ...anna, groups: ['friends'] } }, { autonomy: 3 })).toEqual({ kind: 'skip', reason: 'skipped_group' });
  });
});
