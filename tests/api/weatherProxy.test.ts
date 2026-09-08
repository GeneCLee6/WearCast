import { describe, expect, it, vi } from 'vitest';
import { buildStatusResult, handleWeatherProxy, NOT_CONFIGURED_MESSAGE } from '../../api/_weatherProxy';

/**
 * 天氣反向代理的測試。
 * 這一層是「API Key 不外洩」這件事的守門員，所以雖然 RULES.md 說 Presentation 不強制測試，
 * 這裡屬於安全性關鍵邏輯，必須有測試（呼應 RULES.md 第 6 節「錯了會直接傷害使用者體驗/安全」的判準）。
 */

const ENV = { WEATHER_API_KEY: 'test-key' };

function fakeFetch(body: unknown, status = 200) {
  return vi.fn(async (url: string) => {
    fakeFetch.lastUrl = url;
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  });
}
fakeFetch.lastUrl = '';

describe('handleWeatherProxy', () => {
  it('未設定金鑰時回 503 與明確的中文訊息（不是白畫面也不是 500）', async () => {
    const result = await handleWeatherProxy('/api/weather?op=current&lat=24.8&lon=120.9', {});
    expect(result.status).toBe(503);
    expect(result.body).toEqual({ code: 'not_configured', message: NOT_CONFIGURED_MESSAGE });
  });

  it('把金鑰加在上游 URL 上，但回應內容完全不含金鑰', async () => {
    const fetchImpl = fakeFetch({ main: { temp: 20 } });
    const result = await handleWeatherProxy('/api/weather?op=current&lat=24.8&lon=120.9', ENV, fetchImpl);

    expect(result.status).toBe(200);
    expect(fakeFetch.lastUrl).toContain('api.openweathermap.org');
    expect(fakeFetch.lastUrl).toContain('appid=test-key');
    expect(JSON.stringify(result.body)).not.toContain('test-key');
  });

  it('status 端點只回布林值，不回傳任何金鑰內容', async () => {
    const result = await handleWeatherProxy('/api/weather?op=status', ENV);
    expect(result.body).toEqual({ providers: { openweathermap: true, weatherapi: false }, configured: true });
    expect(JSON.stringify(result.body)).not.toContain('test-key');
  });

  it('buildStatusResult 在完全沒設定時回報 configured=false', () => {
    expect(buildStatusResult({}).body).toEqual({
      providers: { openweathermap: false, weatherapi: false },
      configured: false,
    });
  });

  it('拒絕不合法的經緯度，避免把任意字串接到上游 URL', async () => {
    const fetchImpl = fakeFetch({});
    const result = await handleWeatherProxy('/api/weather?op=current&lat=abc&lon=120.9', ENV, fetchImpl);

    expect(result.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('拒絕未知的操作與未知的供應商', async () => {
    expect((await handleWeatherProxy('/api/weather?op=hack&lat=1&lon=1', ENV)).status).toBe(400);
    expect((await handleWeatherProxy('/api/weather?op=current&provider=evil&lat=1&lon=1', ENV)).status).toBe(400);
  });

  it('geocode 需要 q 參數，且會限制 limit 範圍', async () => {
    expect((await handleWeatherProxy('/api/weather?op=geocode&q=', ENV)).status).toBe(400);

    const fetchImpl = fakeFetch([]);
    await handleWeatherProxy('/api/weather?op=geocode&q=Tokyo&limit=999', ENV, fetchImpl);
    expect(fakeFetch.lastUrl).toContain('limit=10');
  });

  it('上游 429 轉成「已達查詢上限」，401 不洩漏上游錯誤細節', async () => {
    const rateLimited = await handleWeatherProxy('/api/weather?op=current&lat=1&lon=1', ENV, fakeFetch({}, 429));
    expect(rateLimited.status).toBe(429);
    expect(rateLimited.body).toMatchObject({ code: 'rate_limited' });

    const unauthorized = await handleWeatherProxy(
      '/api/weather?op=current&lat=1&lon=1',
      ENV,
      fakeFetch({ secret: 'leak' }, 401),
    );
    expect(unauthorized.status).toBe(502);
    expect(JSON.stringify(unauthorized.body)).not.toContain('leak');
  });

  it('上游連線失敗時不拋例外，回傳可降級處理的錯誤', async () => {
    const failing = vi.fn(async () => {
      throw new Error('network down');
    });
    const result = await handleWeatherProxy('/api/weather?op=current&lat=1&lon=1', ENV, failing);
    expect(result.status).toBe(502);
    expect(result.body).toMatchObject({ code: 'upstream_unreachable' });
  });
});
