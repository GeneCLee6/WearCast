import { createJsonEndpoint } from './_serverless.js';
import { handleWeatherProxy } from './_weatherProxy.js';

/**
 * /api/weather - the Vercel serverless function entry point for the weather reverse proxy.
 *
 * This file deliberately contains one line of logic. The shared HTTP concerns - method checking,
 * environment injection, the JSON error shape, exception containment - live in `_serverless.ts`, and
 * the proxy's own logic lives in `_weatherProxy.ts` (SRP).
 * That split is what lets the local Vite dev server reuse the exact same handler (see api/_routes.ts
 * and vite.config.ts).
 *
 * Supported queries:
 *   /api/weather?op=status                          -> whether the server has a key configured
 *   /api/weather?op=current&lat=..&lon=..           -> current conditions
 *   /api/weather?op=forecast&lat=..&lon=..&days=..  -> multi-day forecast
 *   /api/weather?op=geocode&q=..&limit=..           -> city name search
 *   /api/weather?op=reverse&lat=..&lon=..           -> reverse lookup from coordinates
 * Any of them accepts &provider=openweathermap|weatherapi (default: openweathermap).
 *
 * Keys are read only from server-side environment variables (WEATHER_API_KEY, WEATHERAPI_COM_KEY,
 * both without a VITE_ prefix) and never appear in a response body or in the client bundle.
 */
export default createJsonEndpoint(handleWeatherProxy, ['GET']);
