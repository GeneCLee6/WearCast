import { describe, expect, it, vi } from 'vitest';
import { createJsonEndpoint, jsonError, writeApiResult, type ServerlessResponse } from '../../api/_serverless';
import { API_ROUTES } from '../../api/_routes';

/**
 * 伺服器端路由共用骨架的測試。
 * 這一層決定了所有 /api/* 路由的錯誤格式與安全性行為（不設 CORS、不外洩例外內容），
 * 未來 v2 新增的 /api/chat 也會共用，因此值得測（見 ARCHITECTURE.md 第 7、9 節）。
 */

function fakeResponse() {
  const headers: Record<string, string> = {};
  const res = {
    statusCode: 0,
    body: '',
    setHeader: (name: string, value: string) => {
      headers[name] = value;
    },
    end: (body?: string) => {
      res.body = body ?? '';
    },
  };
  return { res: res as unknown as ServerlessResponse & typeof res, headers };
}

describe('jsonError', () => {
  it('產生統一的 { code, message } 形狀，且不快取', () => {
    expect(jsonError(400, 'bad', '參數不正確')).toEqual({
      status: 400,
      body: { code: 'bad', message: '參數不正確' },
      cacheControl: 'no-store',
    });
  });
});

describe('writeApiResult', () => {
  it('寫入狀態碼、JSON content-type 與 nosniff，且不設定任何 CORS 標頭', () => {
    const { res, headers } = fakeResponse();

    writeApiResult(res, { status: 200, body: { ok: true }, cacheControl: 'public, max-age=60' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('{"ok":true}');
    expect(headers['content-type']).toBe('application/json; charset=utf-8');
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(Object.keys(headers).some((name) => name.toLowerCase().startsWith('access-control'))).toBe(false);
  });

  it('未指定 cacheControl 時預設為 no-store', () => {
    const { res, headers } = fakeResponse();
    writeApiResult(res, { status: 200, body: {} });
    expect(headers['cache-control']).toBe('no-store');
  });
});

describe('createJsonEndpoint', () => {
  it('擋掉不允許的 HTTP 方法', async () => {
    const handler = vi.fn();
    const { res } = fakeResponse();

    await createJsonEndpoint(handler, ['GET'])({ url: '/api/x', method: 'POST' }, res);

    expect(res.statusCode).toBe(405);
    expect(handler).not.toHaveBeenCalled();
  });

  it('handler 拋出例外時回傳一般化的 500，不外洩例外內容', async () => {
    const { res } = fakeResponse();
    const handler = async () => {
      throw new Error('DATABASE_PASSWORD=hunter2');
    };

    await createJsonEndpoint(handler)({ url: '/api/x', method: 'GET' }, res);

    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('hunter2');
    expect(JSON.parse(res.body)).toMatchObject({ code: 'internal_error' });
  });

  it('正常情況把 handler 的結果寫回', async () => {
    const { res } = fakeResponse();
    const handler = async (url: string) => ({ status: 200, body: { url } });

    await createJsonEndpoint(handler)({ url: '/api/x?a=1', method: 'GET' }, res);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ url: '/api/x?a=1' });
  });
});

describe('API_ROUTES', () => {
  it('本機開發伺服器的路由表包含天氣代理', () => {
    expect(Object.keys(API_ROUTES)).toContain('/api/weather');
  });
});
