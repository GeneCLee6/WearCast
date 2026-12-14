import { describe, expect, it } from 'vitest';
import {
  formatClockTime,
  formatHour,
  formatMonthDay,
  formatRelativeMinutes,
  formatWeekday,
  isCacheValid,
  toIsoDate,
} from '../../src/shared/dateFormat';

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

  it('renders clock times in the city timezone, not the viewer timezone', () => {
    // The bug this guards against: a viewer in Taipei (UTC+8) saw Melbourne's 06:30 sunrise
    // rendered as 04:30, because the formatter used the browser's local hours. Passing the city's
    // offset makes the result identical on every machine, which is also why this test can assert an
    // exact string at all.
    const melbourneSunrise = Date.parse('2026-09-08T20:30:00Z'); // 06:30 the next day in UTC+10

    expect(formatClockTime(melbourneSunrise, 10 * 3600)).toBe('06:30');
    expect(formatClockTime(melbourneSunrise, 8 * 3600)).toBe('04:30');
  });

  it('falls back to the viewer timezone when no offset is known', () => {
    // WeatherAPI.com can fail to report an offset. Showing the viewer's time is the honest
    // fallback; showing a confidently wrong city time would be worse.
    const instant = Date.parse('2026-09-08T20:30:00Z');
    const local = new Date(instant);
    const expected = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`;

    expect(formatClockTime(instant)).toBe(expected);
  });

  it('formatHour also honours the city offset', () => {
    const instant = Date.parse('2026-09-09T11:00:00Z'); // 21:00 in UTC+10
    const laterSoNotNow = instant + 6 * 3600 * 1000;

    expect(formatHour(instant, laterSoNotNow, 10 * 3600)).toBe('21:00');
  });

  it('isCacheValid gets the expiry boundary right', () => {
    expect(isCacheValid(1000, 999)).toBe(true);
    expect(isCacheValid(1000, 1000)).toBe(false);
    expect(isCacheValid(1000, 1001)).toBe(false);
  });

  it('formats in Traditional Chinese when asked', () => {
    const today = new Date(2026, 8, 2);
    expect(formatWeekday('2026-09-02', today, 'zh-TW')).toBe('今天');
    expect(formatWeekday('2026-09-03', today, 'zh-TW')).toBe('週四');
    expect(formatMonthDay('2026-09-03', 'zh-TW')).toBe('9/3');
    expect(formatHour(1000, 1000, undefined, 'zh-TW')).toBe('現在');
    expect(formatRelativeMinutes(0, 5 * 60000, 'zh-TW')).toBe('5 分鐘前更新');
    expect(formatRelativeMinutes(0, 0, 'zh-TW')).toBe('剛剛更新');
  });
});
