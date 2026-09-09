import { describe, expect, it } from 'vitest';
import { formatMonthDay, formatWeekday, isCacheValid, toIsoDate } from '../../src/shared/dateFormat';

describe('dateFormat helpers', () => {
  it('toIsoDate produces YYYY-MM-DD', () => {
    const date = new Date(2026, 8, 2); // Month is zero-indexed, so this is September
    expect(toIsoDate(date)).toBe('2026-09-02');
  });

  it('formatWeekday returns Today for today', () => {
    const today = new Date(2026, 8, 2);
    expect(formatWeekday('2026-09-02', today)).toBe('Today');
  });

  it('formatWeekday returns a short weekday name for any other day', () => {
    const today = new Date(2026, 8, 2);
    // 2026-09-03 is a Thursday
    expect(formatWeekday('2026-09-03', today)).toBe('Thu');
  });

  it('formatMonthDay returns day and short month with no leading zero', () => {
    expect(formatMonthDay('2026-01-05')).toBe('5 Jan');
    expect(formatMonthDay('2026-12-31')).toBe('31 Dec');
  });

  it('isCacheValid gets the expiry boundary right', () => {
    expect(isCacheValid(1000, 999)).toBe(true);
    expect(isCacheValid(1000, 1000)).toBe(false);
    expect(isCacheValid(1000, 1001)).toBe(false);
  });
});
