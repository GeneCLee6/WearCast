/**
 * Core logic for the weather API reverse proxy - runtime-agnostic pure functions.
 * Framework-neutral core of the weather proxy: same code serves Vercel functions and the Vite dev server.
 *
 * Why this layer exists (security critical):
 * Vite compiles every `VITE_`-prefixed environment variable into the client bundle, where anyone can
 * read it from DevTools. Managing the key as `VITE_WEATHER_API_KEY` would make it public the moment
 * the app is deployed. This module lets the browser call only our own /api/weather, while the server
 * uses unprefixed variables (WEATHER_API_KEY and friends) to call the third-party API. The key never
 * leaves the server.
 *
 * The leading underscore matters: Vercel treats `api/_*.ts` as an imported module, not a public
 * endpoint.
 */

import { jsonError, type ApiResult, type ServerEnv } from './_serverless.ts';

/**
 * Server-side environment variables. The type lives in _serverless.ts and is shared by every route;
 * this alias keeps call sites in this module reading in weather-proxy terms.
 */
export type WeatherProxyEnv = ServerEnv;

/** The proxy response, sharing one shape with every other server route (see _serverless.ts). */
export type ProxyResult = ApiResult;

/** Supported operations. A provider must answer all of these to be listed in PROVIDERS. */
export type ProxyOperation = 'current' | 'forecast' | 'geocode' | 'reverse';

export interface ProxyRequestParams {
  latitude: number;
  longitude: number;
  /** geocode only: the search string */
  query: string;
  /** geocode only: maximum number of results */
  limit: number;
  /** forecast only: how many days */
  days: number;
}

interface ProviderDefinition {
  /** Name of the server-side environment variable holding this provider's key */
  envKey: keyof WeatherProxyEnv & string;
  /** Only this host may be proxied to, so the endpoint cannot be used as an SSRF relay */
  allowedHost: string;
  buildUrl(operation: ProxyOperation, params: ProxyRequestParams, apiKey: string): string;
}

/**
 * The provider registry. Adding a provider means adding an entry here; handleWeatherProxy's flow
 * never changes (OCP, see RULES.md 1.2).
 */
export const PROVIDERS: Record<string, ProviderDefinition> = {
  openweathermap: {
    envKey: 'WEATHER_API_KEY',
    allowedHost: 'api.openweathermap.org',
    buildUrl(operation, params, apiKey) {
      const base = 'https://api.openweathermap.org';
      switch (operation) {
        case 'current':
          return `${base}/data/2.5/weather?lat=${params.latitude}&lon=${params.longitude}&units=metric&appid=${apiKey}`;
        case 'forecast':
          return `${base}/data/2.5/forecast?lat=${params.latitude}&lon=${params.longitude}&units=metric&appid=${apiKey}`;
        case 'geocode':
          return `${base}/geo/1.0/direct?q=${encodeURIComponent(params.query)}&limit=${params.limit}&appid=${apiKey}`;
        case 'reverse':
          return `${base}/geo/1.0/reverse?lat=${params.latitude}&lon=${params.longitude}&limit=${params.limit}&appid=${apiKey}`;
      }
    },
  },
  weatherapi: {
    envKey: 'WEATHERAPI_COM_KEY',
    allowedHost: 'api.weatherapi.com',
    buildUrl(operation, params, apiKey) {
      const base = 'https://api.weatherapi.com/v1';
      const coords = `${params.latitude},${params.longitude}`;
      switch (operation) {
        case 'current':
          return `${base}/current.json?key=${apiKey}&q=${encodeURIComponent(coords)}&aqi=no`;
        case 'forecast':
          return `${base}/forecast.json?key=${apiKey}&q=${encodeURIComponent(coords)}&days=${params.days}&aqi=no&alerts=no`;
        case 'geocode':
          return `${base}/search.json?key=${apiKey}&q=${encodeURIComponent(params.query)}`;
        case 'reverse':
          return `${base}/search.json?key=${apiKey}&q=${encodeURIComponent(coords)}`;
      }
    },
  },
};

export const NOT_CONFIGURED_MESSAGE =
  'The server has no weather API key configured. Set it in the Vercel project environment variables, or in .env locally, and try again.';

function isConfigured(env: WeatherProxyEnv, providerId: string): boolean {
  const provider = PROVIDERS[providerId];
  if (!provider) return false;
  return (env[provider.envKey] ?? '').trim().length > 0;
}

/** The /api/weather?op=status response: tells the client whether to show the setup prompt, without
    revealing anything about the key itself */
export function buildStatusResult(env: WeatherProxyEnv): ProxyResult {
  const providers: Record<string, boolean> = {};
  for (const providerId of Object.keys(PROVIDERS)) {
    providers[providerId] = isConfigured(env, providerId);
  }
  return {
    status: 200,
    body: { providers, configured: Object.values(providers).some(Boolean) },
    cacheControl: 'no-store',
  };
}

function parseNumber(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type FetchLike = (input: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * Handle one proxied request.
 *
 * @param requestUrl absolute or relative request URL; only the query string is read
 * @param env server-side environment variables
 * @param fetchImpl injectable fetch, for tests (DIP)
 */
export async function handleWeatherProxy(
  requestUrl: string,
  env: WeatherProxyEnv,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<ProxyResult> {
  const url = new URL(requestUrl, 'http://localhost');
  const search = url.searchParams;

  const providerId = search.get('provider') ?? 'openweathermap';
  const operation = search.get('op') ?? '';

  if (operation === 'status') {
    return buildStatusResult(env);
  }

  const provider = PROVIDERS[providerId];
  if (!provider) {
    return jsonError(400, 'unknown_provider', `Unsupported weather provider: ${providerId}`);
  }

  const apiKey = (env[provider.envKey] ?? '').trim();
  if (!apiKey) {
    return jsonError(503, 'not_configured', NOT_CONFIGURED_MESSAGE);
  }

  if (operation !== 'current' && operation !== 'forecast' && operation !== 'geocode' && operation !== 'reverse') {
    return jsonError(400, 'unknown_operation', `Unsupported operation: ${operation || '(empty)'}`);
  }

  // ---- Validation: only well-formed input is forwarded, so no arbitrary string reaches the upstream URL ----
  const query = (search.get('q') ?? '').slice(0, 100);
  if (operation === 'geocode' && query.trim() === '') {
    return jsonError(400, 'invalid_query', 'Provide a city name to search for');
  }

  const latitude = parseNumber(search.get('lat'));
  const longitude = parseNumber(search.get('lon'));
  if (operation !== 'geocode') {
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return jsonError(400, 'invalid_coordinates', 'Latitude or longitude is invalid');
    }
  }

  const params: ProxyRequestParams = {
    latitude: latitude ?? 0,
    longitude: longitude ?? 0,
    query,
    limit: clamp(parseNumber(search.get('limit')) ?? 5, 1, 10),
    days: clamp(parseNumber(search.get('days')) ?? 7, 1, 10),
  };

  const upstreamUrl = provider.buildUrl(operation, params, apiKey);
  if (new URL(upstreamUrl).host !== provider.allowedHost) {
    // Should be unreachable, but this guard stops a future change turning the proxy into an open relay
    return jsonError(500, 'invalid_upstream', 'The proxy target is not on the allow list');
  }

  try {
    const response = await fetchImpl(upstreamUrl);
    if (!response.ok) {
      if (response.status === 429) {
        return jsonError(429, 'rate_limited', 'Weather API rate limit reached. Please try again shortly.');
      }
      if (response.status === 401 || response.status === 403) {
        // Never forward the upstream error body: it can carry key-related detail
        return jsonError(502, 'upstream_auth_failed', 'The weather API key is invalid or not yet activated');
      }
      return jsonError(502, 'upstream_error', `Weather API request failed (status ${response.status})`);
    }

    return {
      status: 200,
      body: await response.json(),
      // Same order of magnitude as the client's 20-minute cache, so the CDN absorbs repeats too
      cacheControl: 'public, max-age=0, s-maxage=600, stale-while-revalidate=1200',
    };
  } catch {
    return jsonError(502, 'upstream_unreachable', 'Could not reach the weather API. Please try again shortly.');
  }
}
