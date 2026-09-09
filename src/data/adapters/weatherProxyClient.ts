import type { WeatherProvider } from '../../config/env';

/**
 * Shared helper for calling our own /api/weather reverse proxy from the client (Data layer).
 * Shared fetch helper for the app's own /api/weather proxy.
 *
 * Why every adapter goes through here (security):
 * the third-party key exists only as a server-side environment variable (WEATHER_API_KEY, with no
 * VITE_ prefix). The client cannot read it and it never enters the JS bundle. All the client knows
 * is how to call our own /api/weather; api/weather.ts supplies the key.
 *
 * Why it is centralised (DRY): the path, the error translation and the not-configured check are
 * written once and shared by OpenWeatherMapAdapter, city search, and any future adapter.
 */

const WEATHER_PROXY_PATH = '/api/weather';

/** With no key configured the proxy answers 503 with this code, which is turned into a message a
    user can act on */
export const NOT_CONFIGURED_CODE = 'not_configured';

interface ProxyErrorBody {
  code?: string;
  message?: string;
}

export interface WeatherProxyQuery {
  op: 'current' | 'forecast' | 'geocode' | 'reverse';
  provider: WeatherProvider;
  latitude?: number;
  longitude?: number;
  query?: string;
  limit?: number;
  days?: number;
}

function buildProxyUrl(query: WeatherProxyQuery): string {
  const params = new URLSearchParams({ op: query.op, provider: query.provider });
  if (query.latitude !== undefined) params.set('lat', String(query.latitude));
  if (query.longitude !== undefined) params.set('lon', String(query.longitude));
  if (query.query !== undefined) params.set('q', query.query);
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.days !== undefined) params.set('days', String(query.days));
  return `${WEATHER_PROXY_PATH}?${params.toString()}`;
}

/**
 * Call the proxy and return the parsed JSON.
 * Any failure throws an Error carrying a message safe to show the user. GetForecastForCity decides
 * how to degrade (ARCHITECTURE.md 6); adapters themselves do no caching and no fallback.
 */
export async function fetchViaWeatherProxy<T>(query: WeatherProxyQuery): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildProxyUrl(query));
  } catch {
    throw new Error('Could not reach the weather service. Check your connection and try again.');
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ProxyErrorBody;
    throw new Error(body.message ?? `The weather service request failed (status ${response.status})`);
  }

  return (await response.json()) as T;
}

export interface WeatherProxyStatus {
  /** True when at least one provider has a key configured */
  configured: boolean;
  /** Per-provider configuration state, e.g. { openweathermap: true, weatherapi: false } */
  providers: Record<string, boolean>;
}

/**
 * Ask the server whether a key is configured.
 * The response contains booleans only and nothing derived from a key, so it is safe for the client.
 */
export async function fetchWeatherProxyStatus(): Promise<WeatherProxyStatus> {
  const response = await fetch(`${WEATHER_PROXY_PATH}?op=status`);
  if (!response.ok) {
    throw new Error(`Could not determine the weather service status (status ${response.status})`);
  }
  return (await response.json()) as WeatherProxyStatus;
}
