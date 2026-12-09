/**
 * Small text helpers for Polish messages. JavaScript's `\b` only knows ASCII letters, so word
 * boundaries are written with Unicode lookarounds.
 */

/** Start of a word: not preceded by a letter or digit. */
export const WB = '(?<![\\p{L}\\p{N}])';
/** End of a word: not followed by a letter or digit. */
export const WE = '(?![\\p{L}\\p{N}])';

export function normalizeSpaces(text: string): string {
  return text.replace(/[   ]/g, ' ');
}

/** Lowercase and strip Polish diacritics, for forgiving keyword matching. */
export function fold(text: string): string {
  return normalizeSpaces(text)
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/**
 * The original words behind a match found in `fold(text)`. Folding keeps one character per
 * character for NFC text, so indexes line up; the span is widened to whole words.
 */
export function originalSpan(text: string, index: number, length: number): string {
  if (fold(text).length !== text.length) return text.slice(index, index + length);
  let start = index;
  let end = index + length;
  while (start > 0 && /[\p{L}\p{N}]/u.test(text[start - 1]!)) start--;
  while (end < text.length && /[\p{L}\p{N}]/u.test(text[end]!)) end++;
  return text.slice(start, end);
}

export function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "1 200,50" -> 1200.5 */
export function parseAmount(raw: string): number {
  return Number(raw.replace(/[ .]/g, '').replace(',', '.'));
}

const CURRENCY = '(?:zł|zl|złotych|złote|złoty|pln)';
const NUMBER = '(\\d{1,3}(?:[ .]\\d{3})+|\\d+)(?:,(\\d{1,2}))?';

/**
 * Money amounts in a message, in złoty. Handles "250 zł", "1 200 zł", "1,5 tys. zł", "PLN 300" and
 * ranges such as "200–300 zł" or "od 200 do 300 zł" (both ends are returned).
 */
export function extractAmounts(text: string): { value: number; raw: string }[] {
  const t = normalizeSpaces(text);
  const out: { value: number; raw: string; at: number }[] = [];
  const taken: [number, number][] = [];
  const free = (m: RegExpMatchArray) => !taken.some(([a, b]) => m.index! < b && a < m.index! + m[0].length);
  const take = (m: RegExpMatchArray) => taken.push([m.index!, m.index! + m[0].length]);
  const num = (whole: string, cents: string | undefined) => parseAmount(whole + (cents ? `,${cents}` : ''));

  const thousands = new RegExp(`${WB}(\\d+(?:,\\d+)?)\\s*tys\\.?\\s*${CURRENCY}${WE}`, 'giu');
  for (const m of t.matchAll(thousands)) {
    out.push({ value: Number(m[1]!.replace(',', '.')) * 1000, raw: m[0].trim(), at: m.index });
    take(m);
  }
  const range = new RegExp(`${WB}(?:od\\s+)?${NUMBER}\\s*(?:[-–—]|do)\\s*${NUMBER}\\s*${CURRENCY}${WE}`, 'giu');
  for (const m of t.matchAll(range)) {
    if (!free(m)) continue;
    out.push({ value: num(m[1]!, m[2]), raw: m[0].trim(), at: m.index });
    out.push({ value: num(m[3]!, m[4]), raw: m[0].trim(), at: m.index });
    take(m);
  }
  const single = new RegExp(`${WB}${NUMBER}\\s*${CURRENCY}${WE}`, 'giu');
  for (const m of t.matchAll(single)) {
    if (!free(m)) continue;
    out.push({ value: num(m[1]!, m[2]), raw: m[0].trim(), at: m.index });
    take(m);
  }
  const prefixed = new RegExp(`${WB}pln\\s*${NUMBER}${WE}`, 'giu');
  for (const m of t.matchAll(prefixed)) {
    if (!free(m)) continue;
    out.push({ value: num(m[1]!, m[2]), raw: m[0].trim(), at: m.index });
    take(m);
  }
  return out.sort((a, b) => a.at - b.at).map(({ value, raw }) => ({ value, raw }));
}

export function extractPercents(text: string): string[] {
  return [...normalizeSpaces(text).matchAll(/(\d+(?:[.,]\d+)?)\s*(?:%|proc\.?|procent\w*)/giu)].map((m) => `${m[1]}%`);
}

/**
 * Clock times written in a message, as minutes since midnight. "15:30", "9.00" and "o 9" /
 * "o godz. 9" count; dates like "12.12" or "12.12.2026" do not.
 */
export function extractTimes(text: string): { minutes: number; raw: string }[] {
  const t = normalizeSpaces(text);
  const out: { minutes: number; raw: string }[] = [];
  const colon = new RegExp(`${WB}([01]?\\d|2[0-3]):([0-5]\\d)${WE}`, 'gu');
  for (const m of t.matchAll(colon)) out.push({ minutes: Number(m[1]) * 60 + Number(m[2]), raw: m[0] });

  // "15.30" is a time, "15.12" (a date) is not: slot minutes are always quarter hours.
  const dot = new RegExp(`${WB}([01]?\\d|2[0-3])\\.(00|15|30|45)(?![\\p{L}\\p{N}]|\\.\\d)`, 'gu');
  for (const m of t.matchAll(dot)) out.push({ minutes: Number(m[1]) * 60 + Number(m[2]), raw: m[0] });

  const hourOnly = new RegExp(
    `${WB}o\\s+(?:godz(?:\\.|inie)?\\s*)?([01]?\\d|2[0-3])(?![\\d:.,]\\d|\\s*(?:godzin|godz\\.?\\s*$|dni|dzie|min|tydz|tygod|zł|zl|pln|m²|m2|%|proc|osob|raz|cm|mm|metr|lat|stopn))${WE}`,
    'giu',
  );
  for (const m of t.matchAll(hourOnly)) {
    if (out.some((o) => o.raw === m[0])) continue;
    out.push({ minutes: Number(m[1]) * 60, raw: m[0] });
  }
  return out;
}

/** Polish mobile and landline numbers, normalised to their last nine digits. */
export function extractPhones(text: string): { digits: string; raw: string }[] {
  const re = /(?<![\d])(?:\+?48[\s-]?)?(\d{3})[\s-]?(\d{3})[\s-]?(\d{3})(?![\d])|(?<![\d])(?:\+?48[\s-]?)?(\d{2})[\s-]?(\d{3})[\s-]?(\d{2})[\s-]?(\d{2})(?![\d])/gu;
  return [...normalizeSpaces(text).matchAll(re)].map((m) => ({
    digits: (m[1] ? `${m[1]}${m[2]}${m[3]}` : `${m[4]}${m[5]}${m[6]}${m[7]}`).slice(-9),
    raw: m[0],
  }));
}

export function phoneDigits(phone: string): string {
  return phone.replace(/\D/g, '').slice(-9);
}

export function extractEmails(text: string): string[] {
  return [...text.matchAll(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu)].map((m) => m[0].toLowerCase());
}

/** Links and bare domains ("example.pl"). Returns lowercase host names. */
export function extractHosts(text: string): string[] {
  const hosts: string[] = [];
  for (const m of text.matchAll(/\bhttps?:\/\/([^\s/?#]+)/giu)) hosts.push(m[1]!.toLowerCase());
  const withoutUrls = text.replace(/\bhttps?:\/\/\S+/giu, ' ').replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, ' ');
  for (const m of withoutUrls.matchAll(/(?<![\p{L}\p{N}@.-])((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:pl|com|eu|net|org|io|info|biz|me|ly|link|app|xyz|ru|shop))(?![\p{L}\p{N}])/giu)) {
    hosts.push(m[1]!.toLowerCase());
  }
  return hosts.map((h) => h.replace(/^www\./, ''));
}

export function hostOf(url: string): string | undefined {
  const m = /^(?:https?:\/\/)?([^\s/?#]+)/i.exec(url.trim());
  return m?.[1]?.toLowerCase().replace(/^www\./, '');
}

/**
 * A matcher for a surname in its Polish case forms: "Kowalski" also finds "Kowalskiego" and
 * "Kowalskich". Case-sensitive on purpose, so "Nowak" does not match the adjective "nowa".
 */
export function nameMatcher(name: string): RegExp | null {
  const n = name.trim();
  if (n.length < 3) return null;
  const stem = n.length >= 7 ? n.slice(0, -2) : n;
  return new RegExp(`${WB}${escapeRegExp(stem)}\\p{Ll}{0,5}${WE}`, 'u');
}
