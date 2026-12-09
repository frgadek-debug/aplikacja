import { describe, expect, it } from 'vitest';
import { extractAmounts, extractHosts, extractPhones, extractTimes, nameMatcher } from '../text';

describe('extractAmounts', () => {
  it('finds single amounts, ranges, thousands and PLN prefixes', () => {
    expect(extractAmounts('Cena od 120 zł/m², fugowanie 300–600 zł, dojazd 50 zł.').map((a) => a.value)).toEqual([120, 300, 600, 50]);
    expect(extractAmounts('Razem 1 200 zł').map((a) => a.value)).toEqual([1200]);
    expect(extractAmounts('ok. 1,5 tys. zł').map((a) => a.value)).toEqual([1500]);
    expect(extractAmounts('PLN 250').map((a) => a.value)).toEqual([250]);
    expect(extractAmounts('od 200 do 300 złotych').map((a) => a.value)).toEqual([200, 300]);
    expect(extractAmounts('99,99 zł').map((a) => a.value)).toEqual([99.99]);
  });

  it('ignores numbers that are not money', () => {
    expect(extractAmounts('W 2026 roku, łazienka 6 m², 3 dni pracy')).toEqual([]);
  });
});

describe('extractTimes', () => {
  it('reads colon, dot and "o 9" forms', () => {
    expect(extractTimes('w czwartek o 15:30 albo o 9').map((t) => t.minutes)).toEqual([930, 540]);
    expect(extractTimes('o godz. 10 lub 16.45').map((t) => t.minutes)).toEqual([1005, 600]);
  });

  it('does not take dates or durations for times', () => {
    expect(extractTimes('12.12.2026 albo 15.12')).toEqual([]);
    expect(extractTimes('przesuniemy o 2 godziny, o 3 dni')).toEqual([]);
  });
});

describe('contact data', () => {
  it('normalises Polish phone numbers', () => {
    expect(extractPhones('600 100 200, +48 501-234-567, 22 123 45 67').map((p) => p.digits)).toEqual(['600100200', '501234567', '221234567']);
  });

  it('finds links and bare domains, not e-mail domains', () => {
    expect(extractHosts('https://www.wojcikplytki.pl/cennik i evil.example.ru, pisz na jan@firma.pl')).toEqual(['wojcikplytki.pl', 'evil.example.ru']);
  });
});

describe('nameMatcher', () => {
  it('matches Polish case forms of a surname, case-sensitively', () => {
    const kowalski = nameMatcher('Kowalski')!;
    expect(kowalski.test('u Kowalskich')).toBe(true);
    expect(kowalski.test('pani Kowalska')).toBe(true);
    expect(kowalski.test('kowalski')).toBe(false);
    const nowak = nameMatcher('Nowak')!;
    expect(nowak.test('Nowa łazienka')).toBe(false);
    expect(nowak.test('pani Nowakowej')).toBe(true);
  });
});
