import { create } from 'zustand';
import { fetchWeatherProxyStatus } from '../../data/adapters/weatherProxyClient';
import { appConfig } from '../../config/env';

/**
 * useApiStatusStore: Application-layer state answering "does the server have a weather API key?"
 *
 * Why it exists: once the key moved server-side, the client can no longer know at build time
 * whether one is configured - which is precisely the point of the security fix. So it asks once at
 * runtime via /api/weather?op=status, whose response is booleans only and contains nothing derived
 * from a key.
 *
 * It has exactly one job: decide whether to show the "no API key configured" setup banner.
 * Failures fetching weather still follow the normal degradation path (ARCHITECTURE.md 6) and do not
 * depend on this store.
 */

export type ApiStatus =
  /** Not asked yet */
  | 'unknown'
  /** The server has a key configured */
  | 'configured'
  /** The server has no key, so the setup guidance should be shown */
  | 'not-configured'
  /** Could not ask - e.g. serving dist directly, or the proxy is not deployed */
  | 'unreachable';

interface ApiStatusState {
  status: ApiStatus;
  checkStatus: () => Promise<void>;
}

export const useApiStatusStore = create<ApiStatusState>((set, get) => ({
  status: 'unknown',
  checkStatus: async () => {
    // Fixture mode needs no real key, so treat it as configured
    if (appConfig.useMockWeather) {
      set({ status: 'configured' });
      return;
    }
    if (get().status !== 'unknown') return;

    try {
      const result = await fetchWeatherProxyStatus();
      const configured = result.providers?.[appConfig.weatherProvider] ?? result.configured;
      set({ status: configured ? 'configured' : 'not-configured' });
    } catch {
      set({ status: 'unreachable' });
    }
  },
}));
