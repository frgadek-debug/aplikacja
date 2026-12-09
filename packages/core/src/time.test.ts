import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, formatTime, parseTime, startOfWeek, weekdayOf } from './time';

describe('time', () => {
  it('parses and formats', () => {
    expect(parseTime('08:05')).toBe(485);
    expect(formatTime(485)).toBe('8:05');
    expect(() => parseTime('25:00')).toThrow();
  });
  it('does date math across months and DST', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(daysBetween('2026-12-08', '2026-12-15')).toBe(7);
    expect(weekdayOf('2026-12-08')).toBe(2);
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
  });
});
