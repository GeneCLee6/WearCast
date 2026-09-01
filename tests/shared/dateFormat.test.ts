import { describe, expect, it } from 'vitest';
import { formatMonthDay, formatWeekday, isCacheValid, toIsoDate } from '../../src/shared/dateFormat';

describe('dateFormat 工具', () => {
  it('toIsoDate 轉換為 YYYY-MM-DD', () => {
    const date = new Date(2026, 8, 2); // 月份 0-index，9 月
    expect(toIsoDate(date)).toBe('2026-09-02');
  });

  it('formatWeekday 對今天回傳「今天」', () => {
    const today = new Date(2026, 8, 2);
    expect(formatWeekday('2026-09-02', today)).toBe('今天');
  });

  it('formatWeekday 對非今天回傳中文週幾', () => {
    const today = new Date(2026, 8, 2);
    // 2026-09-03 是星期四
    expect(formatWeekday('2026-09-03', today)).toBe('週四');
  });

  it('formatMonthDay 回傳去除前導零的 月/日', () => {
    expect(formatMonthDay('2026-01-05')).toBe('1/5');
    expect(formatMonthDay('2026-12-31')).toBe('12/31');
  });

  it('isCacheValid 正確判斷過期邊界', () => {
    expect(isCacheValid(1000, 999)).toBe(true);
    expect(isCacheValid(1000, 1000)).toBe(false);
    expect(isCacheValid(1000, 1001)).toBe(false);
  });
});
