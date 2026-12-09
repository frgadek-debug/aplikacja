import { addDays, makeDate, type LocalDate } from './time';

/** Easter Sunday (Gregorian), anonymous algorithm (Meeus/Jones/Butcher). */
export function easterSunday(year: number): LocalDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return makeDate(year, month, day);
}

/**
 * Statutory public holidays in Poland (days free from work).
 * Christmas Eve (24 Dec) is a public holiday from 2025 onwards.
 */
export function polishPublicHolidays(year: number): LocalDate[] {
  const easter = easterSunday(year);
  const days = [
    makeDate(year, 1, 1),
    makeDate(year, 1, 6),
    easter,
    addDays(easter, 1),
    makeDate(year, 5, 1),
    makeDate(year, 5, 3),
    addDays(easter, 49), // Pentecost
    addDays(easter, 60), // Corpus Christi
    makeDate(year, 8, 15),
    makeDate(year, 11, 1),
    makeDate(year, 11, 11),
    makeDate(year, 12, 25),
    makeDate(year, 12, 26),
  ];
  if (year >= 2025) days.push(makeDate(year, 12, 24));
  return days.sort();
}
