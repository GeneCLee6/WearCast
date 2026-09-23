import type { ApiBodyRouteHandler, ApiRouteHandler } from './_serverless.ts';
import { handleWeatherProxy } from './_weatherProxy.ts';
import { handleChatProxy } from './_chatProxy.ts';

/**
 * The server-side route table.
 *
 * In production Vercel maps files under `api/` to routes automatically (`api/weather.ts` becomes
 * `/api/weather`). This table exists for the local dev server: `vite dev` does not run Vercel
 * functions, so vite.config.ts mounts the same handlers as middleware based on this table.
 *
 * There are two tables because there are two handler shapes: GET routes need only the URL, while a
 * POST route needs the parsed body and the headers. Adding a route means adding one line to whichever
 * table matches - no change to vite.config.ts and no change to any existing route (OCP).
 */

/** GET routes, which need only the request URL */
export const API_ROUTES: Record<string, ApiRouteHandler> = {
  '/api/weather': handleWeatherProxy,
};

/** POST routes, which need the parsed body and the request headers */
export const API_BODY_ROUTES: Record<string, ApiBodyRouteHandler> = {
  '/api/chat': handleChatProxy,
};
