/**
 * The morning briefing on Dziś (doc 5.7): a greeting by name and two or three sentences about the
 * day, put together by code from the calendar, the queue and the reminders.
 */
import { addDays, formatTime } from '@terminai/core';
import i18n from '../i18n';
import { unconfirmed } from './reminders';
import type { Clock } from './scheduling';
import type { BusinessInfo, CalendarEvent, Conversation } from './types';

/** The owner's first name, from the signature ("Marek Wójcik, Wójcik Płytki" gives "Marek"). */
export function ownerFirstName(business: BusinessInfo): string {
  const person = business.profile.ownerSignature.split(',')[0]?.trim() ?? '';
  return person.split(/\s+/)[0] ?? '';
}

export function greeting(business: BusinessInfo, clock: Clock): string {
  const hello = i18n.t(clock.minutes >= 18 * 60 ? 'briefing.evening' : 'briefing.morning');
  const name = ownerFirstName(business);
  return name ? i18n.t('briefing.withName', { hello, name }) : hello;
}

interface BriefingInput {
  waiting: number;
  events: CalendarEvent[];
  conversations: Conversation[];
  clock: Clock;
  demo: boolean;
}

/** Up to three sentences: what waits for the owner, the rest of today, and who has not confirmed (or what the AI did). */
export function briefing({ waiting, events, conversations, clock, demo }: BriefingInput): string {
  const t = i18n.t.bind(i18n);
  const sentences = [waiting ? t('briefing.waiting', { count: waiting }) : t('briefing.nothingWaiting')];

  const left = events.filter((e) => e.date === clock.date && e.end > clock.minutes && e.kind !== 'hold').sort((a, b) => a.start - b.start);
  const item = (e: CalendarEvent) =>
    e.start <= clock.minutes ? t('briefing.itemUntil', { title: e.title, time: formatTime(e.end) }) : t('briefing.itemAt', { title: e.title, time: formatTime(e.start) });
  if (!left.length) sentences.push(t('briefing.planEmpty'));
  else if (left.length === 1) sentences.push(t('briefing.planOne', { a: item(left[0]!) }));
  else if (left.length === 2) sentences.push(t('briefing.planTwo', { a: item(left[0]!), b: item(left[1]!) }));
  else sentences.push(t('briefing.planMany', { a: item(left[0]!), count: left.length - 1 }));

  const risky = unconfirmed(events, clock);
  if (risky.length) {
    const names = risky.map((e) =>
      t('briefing.unconfirmedItem', { name: e.client?.name ?? e.title, day: t(e.date === clock.date ? 'dates.today' : 'dates.tomorrow'), time: formatTime(e.start) }),
    );
    sentences.push(t('briefing.unconfirmed', { names: names.join(', ') }));
  } else {
    const handled = conversations.filter((c) => c.aiDid && c.status === 'ai_replied').length;
    if (handled) sentences.push(t(demo ? 'briefing.aiOvernight' : 'briefing.aiReplied', { count: handled }));
  }
  return sentences.join(' ');
}

/** True when tomorrow already has entries, so the evening view can mention it. */
export const hasTomorrow = (events: CalendarEvent[], clock: Clock) => events.some((e) => e.date === addDays(clock.date, 1));
