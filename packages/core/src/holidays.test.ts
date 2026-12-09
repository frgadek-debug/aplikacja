import { describe, expect, it } from 'vitest';
import { easterSunday, polishPublicHolidays } from './holidays';

describe('polish holidays', () => {
  it('computes Easter', () => {
    expect(easterSunday(2025)).toBe('2025-04-20');
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
  });

  it('lists movable and fixed holidays', () => {
    const h = polishPublicHolidays(2026);
    expect(h).toContain('2026-04-06'); // Easter Monday
    expect(h).toContain('2026-06-04'); // Corpus Christi
    expect(h).toContain('2026-12-24'); // Christmas Eve, free since 2025
    expect(h).toContain('2026-11-11');
    expect(h).toHaveLength(14);
    expect(polishPublicHolidays(2024)).not.toContain('2024-12-24');
  });
});
