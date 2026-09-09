import { describe, expect, it } from 'vitest';
import { formatMonthDay, formatWeekday, isCacheValid, toIsoDate } from '../../src/shared/dateFormat';

describe('dateFormat 工具', () => {
  it('toIsoDate 轉換為 YYYY-MM-DD', () => {
    const date = new Date(2026, 8, 2); // 月份 0-index，9 月
    expect(toIsoDate(date)).toBe('2026-09-02');
  });

  it('formatWeekday 對今天回傳 Today', () => {
    const today = new Date(2026, 8, 2);
    expect(formatWeekday('2026-09-02', today)).toBe('Today');
  });

  it('formatWeekday 對非今天回傳英文週幾縮寫', () => {
    const today = new Date(2026, 8, 2);
    // 2026-09-03 是星期四
    expect(formatWeekday('2026-09-03', today)).toBe('Thu');
  });

  it('formatMonthDay 回傳去除前導零的「日 月縮寫」', () => {
    expect(formatMonthDay('2026-01-05')).toBe('5 Jan');
    expect(formatMonthDay('2026-12-31')).toBe('31 Dec');
  });

  it('isCacheValid 正確判斷過期邊界', () => {
    expect(isCacheValid(1000, 999)).toBe(true);
    expect(isCacheValid(1000, 1000)).toBe(false);
    expect(isCacheValid(1000, 1001)).toBe(false);
  });
});
