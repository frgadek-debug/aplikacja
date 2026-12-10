/**
 * "Ile zaoszczędziłeś" (doc 7.3, item 19): what the AI took off the owner's hands this week.
 * Rough minutes per task, shown as an estimate, never as an exact figure.
 */
import { weekStats } from '../data/demo';
import type { Conversation } from './types';

/** A typical reply to a client typed on a phone. */
export const MINUTES_PER_REPLY = 4;
/** Agreeing on a time takes a few messages more. */
export const MINUTES_PER_BOOKING = 6;

export interface Savings {
  replied: number;
  booked: number;
  outsideHours: number;
  minutes: number;
}

export function weekSavings(conversations: Conversation[], demo: boolean): Savings {
  const base = demo
    ? weekStats
    : {
        replied: conversations.filter((c) => c.aiDid && c.status === 'ai_replied').length,
        booked: conversations.filter((c) => c.aiDid && c.intent === 'booking' && c.status === 'ai_replied').length,
        outsideHours: 0,
      };
  return { ...base, minutes: base.replied * MINUTES_PER_REPLY + base.booked * MINUTES_PER_BOOKING };
}
