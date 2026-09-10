import { describe, expect, it, vi } from 'vitest';
import { buildStatusResult, handleWeatherProxy, NOT_CONFIGURED_MESSAGE } from '../../api/_weatherProxy';

/**
 * Tests for the weather reverse proxy.
 * This layer is the gatekeeper for "the API key never leaks". RULES.md does not mandate tests for
 * Presentation, but this is security-critical logic and therefore must be covered - it matches the
 * RULES.md section 6 criterion of "getting it wrong directly harms the user or their security".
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
  it('answers 503 with an explicit message when no key is configured - not a blank screen, not a 500', async () => {
    const result = await handleWeatherProxy('/api/weather?op=current&lat=24.8&lon=120.9', {});
    expect(result.status).toBe(503);
    expect(result.body).toEqual({ code: 'not_configured', message: NOT_CONFIGURED_MESSAGE });
  });

  it('adds the key to the upstream URL while the response contains no trace of it', async () => {
    const fetchImpl = fakeFetch({ main: { temp: 20 } });
    const result = await handleWeatherProxy('/api/weather?op=current&lat=24.8&lon=120.9', ENV, fetchImpl);

    expect(result.status).toBe(200);
    expect(fakeFetch.lastUrl).toContain('api.openweathermap.org');
    expect(fakeFetch.lastUrl).toContain('appid=test-key');
    expect(JSON.stringify(result.body)).not.toContain('test-key');
  });

  it('the status endpoint returns booleans only and nothing derived from a key', async () => {
    const result = await handleWeatherProxy('/api/weather?op=status', ENV);
    expect(result.body).toEqual({
      providers: { openweathermap: true, weatherapi: false, openmeteo: true },
      configured: true,
    });
    expect(JSON.stringify(result.body)).not.toContain('test-key');
  });

  it('reports a keyless provider as ready even with no environment at all', () => {
    // Open-Meteo needs no credential, so it is usable on a completely unconfigured server. The
    // per-provider map is what the client actually reads (see useApiStatusStore), which is why the
    // key-requiring providers must still report false here rather than being masked by the
    // aggregate flag.
    expect(buildStatusResult({}).body).toEqual({
      providers: { openweathermap: false, weatherapi: false, openmeteo: true },
      configured: true,
    });
  });

  it('rejects malformed coordinates, so no arbitrary string reaches the upstream URL', async () => {
    const fetchImpl = fakeFetch({});
    const result = await handleWeatherProxy('/api/weather?op=current&lat=abc&lon=120.9', ENV, fetchImpl);

    expect(result.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects unknown operations and unknown providers', async () => {
    expect((await handleWeatherProxy('/api/weather?op=hack&lat=1&lon=1', ENV)).status).toBe(400);
    expect((await handleWeatherProxy('/api/weather?op=current&provider=evil&lat=1&lon=1', ENV)).status).toBe(400);
  });

  it('geocode requires q and clamps limit to a sane range', async () => {
    expect((await handleWeatherProxy('/api/weather?op=geocode&q=', ENV)).status).toBe(400);

    const fetchImpl = fakeFetch([]);
    await handleWeatherProxy('/api/weather?op=geocode&q=Tokyo&limit=999', ENV, fetchImpl);
    expect(fakeFetch.lastUrl).toContain('limit=10');
  });

  it('turns an upstream 429 into a rate-limit message, and a 401 into one leaking no upstream detail', async () => {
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

  it('does not throw when the upstream is unreachable, returning an error the caller can degrade on', async () => {
    const failing = vi.fn(async () => {
      throw new Error('network down');
    });
    const result = await handleWeatherProxy('/api/weather?op=current&lat=1&lon=1', ENV, failing);
    expect(result.status).toBe(502);
    expect(result.body).toMatchObject({ code: 'upstream_unreachable' });
  });
});
