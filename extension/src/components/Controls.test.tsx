import { describe, expect, it } from 'vitest';
import { setDateLocale } from '../readback';
import { dayName } from './Controls';

describe('a special day in opening hours', () => {
  it('is named as the dialog writes every date, with a short month', () => {
    try {
      // A site with no country.
      setDateLocale('en');
      expect(dayName('2026-12-24')).toBe('Dec 24, 2026');
      setDateLocale('en-GB');
      expect(dayName('2026-12-24')).toBe('24 Dec 2026');
      // A locale with another calendar: the year every other date shows.
      setDateLocale('th-TH');
      expect(dayName('2026-12-24')).toMatch(/2026$/);
    } finally {
      setDateLocale(undefined);
    }
  });
});
