import { addDays, dayOfMonth, formatTime, monthOf, weekdayOf, type LocalDate, type Minutes, type Weekday, type WorkingHours } from '@terminai/core';
import type { PriceSpec } from '@terminai/agent';
import i18n from './index';

const list = (key: 'weekdays' | 'weekdaysAcc' | 'weekdaysAt' | 'weekdaysShort' | 'monthsGen' | 'months'): string[] =>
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

/** "we wtorek 8 grudnia o 16:00": the slot with its preposition, for replies ("Mogę przyjechać ..."). */
export function atSlot(date: LocalDate, start: Minutes): string {
  return i18n.t('dates.slotPhrase', {
    weekday: list('weekdaysAt')[weekdayOf(date)],
    day: dayOfMonth(date),
    month: list('monthsGen')[monthOf(date) - 1],
    time: formatTime(start),
  });
}

/** Lower-cases the first letter, for a title used inside a sentence ("przypominamy: oględziny kuchni"). */
export const lowerFirst = (s: string) => (s ? s[0]!.toLocaleLowerCase('pl') + s.slice(1) : s);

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

/** "od 120 zł/m²", "90–140 zł", "bezpłatnie": how a price looks in the app. */
export function priceLabel(price: PriceSpec): string {
  const amount = (n: number | undefined) => (n ?? 0).toLocaleString('pl-PL');
  const base =
    price.type === 'free' || price.type === 'quote'
      ? i18n.t(`price.${price.type}`)
      : price.type === 'range'
        ? i18n.t('price.range', { min: amount(price.min), max: amount(price.max) })
        : i18n.t(`price.${price.type}`, { amount: amount(price.min) });
  return price.unit && price.type !== 'free' && price.type !== 'quote' ? i18n.t('price.perUnit', { price: base, unit: price.unit }) : base;
}

/** "45 min", "8 h", "1 h 30 min" */
export function durationLabel(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return i18n.t('duration.minutes', { m });
  return m ? i18n.t('duration.hoursMinutes', { h, m }) : i18n.t('duration.hours', { h });
}

const MON_FIRST: Weekday[] = [1, 2, 3, 4, 5, 6, 0];
const clock = (m: Minutes) => formatTime(m).replace(/:00$/, '');

/**
 * Working hours as one line for the AI and the settings list: "pn–pt 8–17, so 8–13".
 * Neighbouring days with the same hours are joined; a day with two ranges reads "8–12 i 13–17".
 */
export function hoursText(hours: WorkingHours): string {
  const short = list('weekdaysShort').map((d) => d.toLowerCase());
  const ranges = (day: Weekday) => (hours[day] ?? []).map((r) => i18n.t('dates.range', { start: clock(r.start), end: clock(r.end) })).join(i18n.t('dates.and'));
  const groups: { from: Weekday; to: Weekday; text: string }[] = [];
  for (const day of MON_FIRST) {
    const text = ranges(day);
    const last = groups[groups.length - 1];
    if (!text) continue;
    if (last && last.text === text && MON_FIRST.indexOf(last.to) === MON_FIRST.indexOf(day) - 1) last.to = day;
    else groups.push({ from: day, to: day, text });
  }
  return groups.map((g) => `${g.from === g.to ? short[g.from] : i18n.t('dates.range', { start: short[g.from], end: short[g.to] })} ${g.text}`).join(', ');
}
