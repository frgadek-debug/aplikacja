/**
 * Reminders, confirmations and thank-you notes (doc 5.8). The texts are composed by code, never by
 * the model, and always carry the AI signature because they go out automatically.
 */
import { addDays, type LocalDate, type Minutes } from '@terminai/core';
import i18n from '../i18n';
import { slotPhrase } from '../i18n/format';
import { placeLabel, type Clock } from './scheduling';
import type { BusinessInfo, CalendarEvent, ReminderSettings, Stamp } from './types';

export type PlannedKind = 'day_before' | 'two_hours' | 'thanks';

export interface PlannedMessage {
  eventId: string;
  kind: PlannedKind;
  at: Stamp;
  clientName: string;
  title: string;
}

const DAY = 24 * 60;

function shift(date: LocalDate, minutes: Minutes, delta: number): Stamp {
  let m = minutes + delta;
  let d = date;
  while (m < 0) {
    m += DAY;
    d = addDays(d, -1);
  }
  while (m >= DAY) {
    m -= DAY;
    d = addDays(d, 1);
  }
  return { date: d, minutes: m };
}

const earlier = (a: Stamp, b: Stamp) => a.date < b.date || (a.date === b.date && a.minutes < b.minutes);
const forClient = (e: CalendarEvent) => !!e.client && (e.kind === 'visit' || e.kind === 'job');

/** A reminder goes out for a client's visit and for the first day of a job; later days are already agreed on site. */
export function remindable(e: CalendarEvent, events: CalendarEvent[]): boolean {
  if (!forClient(e)) return false;
  return !e.jobId || !events.some((o) => o.jobId === e.jobId && forClient(o) && o.date < e.date);
}

/** A thank-you goes after a visit and after the last day of a job, not after an inspection (the quote follows that). */
export function thankable(e: CalendarEvent, events: CalendarEvent[]): boolean {
  if (!forClient(e) || e.tag === 'inspection') return false;
  return !e.jobId || !events.some((o) => o.jobId === e.jobId && forClient(o) && o.date > e.date);
}

/** What the AI will send in the coming days, earliest first. */
export function upcomingMessages(events: CalendarEvent[], settings: ReminderSettings, clock: Clock, days = 3): PlannedMessage[] {
  const now = { date: clock.date, minutes: clock.minutes };
  const until = { date: addDays(clock.date, days), minutes: clock.minutes };
  const out: PlannedMessage[] = [];
  for (const e of events) {
    const add = (kind: PlannedKind, at: Stamp) => {
      if (!earlier(at, now) && earlier(at, until)) out.push({ eventId: e.id, kind, at, clientName: e.client!.name, title: e.title });
    };
    if (remindable(e, events)) {
      if (settings.dayBefore && !e.reminder) add('day_before', shift(e.date, e.start, -DAY));
      if (settings.twoHours && e.reminder !== 'confirmed') add('two_hours', shift(e.date, e.start, -120));
    }
    if (settings.afterVisit && thankable(e, events)) add('thanks', shift(e.date, e.end, 60));
  }
  return out.sort((a, b) => (earlier(a.at, b.at) ? -1 : earlier(b.at, a.at) ? 1 : 0));
}

/** Entries today (not yet over) and tomorrow whose client got a reminder but has not confirmed. */
export function unconfirmed(events: CalendarEvent[], clock: Clock): CalendarEvent[] {
  const tomorrow = addDays(clock.date, 1);
  return events
    .filter((e) => (e.reminder === 'sent' || e.reminder === 'resent') && ((e.date === clock.date && e.end > clock.minutes) || e.date === tomorrow))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
}

/** The reminder text: the first one, or the second ("checking the time") when the client has not answered. */
export function reminderText(e: CalendarEvent, business: BusinessInfo, second = false): string {
  const place = placeLabel(e.place);
  const body = i18n.t(second ? 'reminders.secondMessage' : 'reminders.message', {
    title: e.title,
    when: slotPhrase(e.date, e.start),
    place: place ? `, ${place}` : '',
  });
  return `${body}\n\n${business.profile.aiSignature}`;
}

/** The thank-you note, with the review link when the owner gave one. */
export function thanksText(business: BusinessInfo, reviewLink: string): string {
  const link = reviewLink.trim();
  const body = link ? i18n.t('reminders.thanksWithLink', { link }) : i18n.t('reminders.thanks');
  return `${body}\n\n${business.profile.aiSignature}`;
}
