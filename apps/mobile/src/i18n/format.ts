import { addDays, dayOfMonth, formatTime, monthOf, weekdayOf, type LocalDate, type Minutes } from '@terminai/core';
import i18n from './index';

const list = (key: 'weekdays' | 'weekdaysAcc' | 'weekdaysShort' | 'monthsGen' | 'months'): string[] =>
  i18n.t(`dates.${key}`, { returnObjects: true }) as string[];

export const capitalize = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** "wtorek 8 grudnia" */
export function longDay(date: LocalDate): string {
  return i18n.t('dates.longDay', {
    weekday: list('weekdays')[weekdayOf(date)],
    day: dayOfMonth(date),
    month: list('monthsGen')[monthOf(date) - 1],
  });
}

/** "Wt 8.12" */
export function shortDay(date: LocalDate): string {
  return i18n.t('dates.shortDay', { weekday: list('weekdaysShort')[weekdayOf(date)], day: dayOfMonth(date), month: monthOf(date) });
}

export function weekdayShort(date: LocalDate): string {
  return list('weekdaysShort')[weekdayOf(date)]!;
}

export function monthName(date: LocalDate): string {
  return list('months')[monthOf(date) - 1]!;
}

/** "czwartek 10 grudnia o 15:15", used inside replies to clients ("Mogę przyjechać w ..."). */
export function slotPhrase(date: LocalDate, start: Minutes): string {
  return i18n.t('dates.slotPhrase', {
    weekday: list('weekdaysAcc')[weekdayOf(date)],
    day: dayOfMonth(date),
    month: list('monthsGen')[monthOf(date) - 1],
    time: formatTime(start),
  });
}

/** "dziś", "jutro" or "czwartek 10.12" */
export function relativeDay(date: LocalDate, today: LocalDate): string {
  if (date === today) return i18n.t('dates.today');
  if (date === addDays(today, 1)) return i18n.t('dates.tomorrow');
  return `${list('weekdays')[weekdayOf(date)]} ${dayOfMonth(date)}.${monthOf(date)}`;
}

/** List timestamp: "6:52" today, "wczoraj" yesterday, otherwise "3.12". */
export function stampShort(at: { date: LocalDate; minutes: Minutes }, today: LocalDate): string {
  if (at.date === today) return formatTime(at.minutes);
  if (at.date === addDays(today, -1)) return i18n.t('dates.yesterday');
  return `${dayOfMonth(at.date)}.${monthOf(at.date)}`;
}

/** Bubble timestamp: "6:52" today, "wczoraj 21:14" yesterday. */
export function stampLong(at: { date: LocalDate; minutes: Minutes }, today: LocalDate): string {
  if (at.date === today) return formatTime(at.minutes);
  if (at.date === addDays(today, -1)) return `${i18n.t('dates.yesterday')} ${formatTime(at.minutes)}`;
  return `${dayOfMonth(at.date)}.${monthOf(at.date)} ${formatTime(at.minutes)}`;
}

export function range(start: Minutes, end: Minutes): string {
  return i18n.t('dates.range', { start: formatTime(start), end: formatTime(end) });
}
