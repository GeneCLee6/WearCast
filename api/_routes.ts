import type { ApiRouteHandler } from './_serverless.ts';
import { handleWeatherProxy } from './_weatherProxy.ts';

/**
 * The server-side route table.
 *
 * In production Vercel maps files under `api/` to routes automatically (`api/weather.ts` becomes
 * `/api/weather`). This table exists for the local dev server: `vite dev` does not run Vercel
 * functions, so vite.config.ts mounts the same handlers as middleware based on this table.
 *
 * Adding a server-side route (for example the v2 chat endpoint `/api/chat`):
 *   1. Add `api/_chatProxy.ts` exporting an ApiRouteHandler.
 *   2. Add `api/chat.ts`: `export default createJsonEndpoint(handleChatProxy, ['POST'])`.
 *   3. Add one line to the table below.
 * Neither vite.config.ts nor any existing route needs to change (OCP).
 */
export const API_ROUTES: Record<string, ApiRouteHandler> = {
  '/api/weather': handleWeatherProxy,
};
