import { describe, expect, it, vi } from 'vitest';
import { createJsonEndpoint, jsonError, writeApiResult, type ServerlessResponse } from '../../api/_serverless';
import { API_ROUTES } from '../../api/_routes';

/**
 * Tests for the shared server-route skeleton.
 * This layer fixes the error shape and the security behaviour of every /api/* route - no CORS, no
 * exception detail leaked - and the v2 /api/chat will share it, which is why it earns tests
 * (ARCHITECTURE.md sections 7 and 9).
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
  it('produces the uniform { code, message } shape and does not cache', () => {
    expect(jsonError(400, 'bad', 'Invalid parameter')).toEqual({
      status: 400,
      body: { code: 'bad', message: 'Invalid parameter' },
      cacheControl: 'no-store',
    });
  });
});

describe('writeApiResult', () => {
  it('writes the status, JSON content type and nosniff, and sets no CORS header', () => {
    const { res, headers } = fakeResponse();

    writeApiResult(res, { status: 200, body: { ok: true }, cacheControl: 'public, max-age=60' });

    expect(res.statusCode).toBe(200);
    expect(res.body).toBe('{"ok":true}');
    expect(headers['content-type']).toBe('application/json; charset=utf-8');
    expect(headers['cache-control']).toBe('public, max-age=60');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(Object.keys(headers).some((name) => name.toLowerCase().startsWith('access-control'))).toBe(false);
  });

  it('defaults to no-store when cacheControl is not given', () => {
    const { res, headers } = fakeResponse();
    writeApiResult(res, { status: 200, body: {} });
    expect(headers['cache-control']).toBe('no-store');
  });
});

describe('createJsonEndpoint', () => {
  it('rejects HTTP methods that are not allowed', async () => {
    const handler = vi.fn();
    const { res } = fakeResponse();

    await createJsonEndpoint(handler, ['GET'])({ url: '/api/x', method: 'POST' }, res);

    expect(res.statusCode).toBe(405);
    expect(handler).not.toHaveBeenCalled();
  });

  it('returns a generic 500 when a handler throws, leaking nothing from the exception', async () => {
    const { res } = fakeResponse();
    const handler = async () => {
      throw new Error('DATABASE_PASSWORD=hunter2');
    };

    await createJsonEndpoint(handler)({ url: '/api/x', method: 'GET' }, res);

    expect(res.statusCode).toBe(500);
    expect(res.body).not.toContain('hunter2');
    expect(JSON.parse(res.body)).toMatchObject({ code: 'internal_error' });
  });

  it('writes the handler result back on the happy path', async () => {
    const { res } = fakeResponse();
    const handler = async (url: string) => ({ status: 200, body: { url } });

    await createJsonEndpoint(handler)({ url: '/api/x?a=1', method: 'GET' }, res);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ url: '/api/x?a=1' });
  });
});

describe('API_ROUTES', () => {
  it('the dev server route table includes the weather proxy', () => {
    expect(Object.keys(API_ROUTES)).toContain('/api/weather');
  });
});
