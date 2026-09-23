/**
 * The shared skeleton for server-side routes, independent of any runtime.
 * Shared plumbing for every server-side route: env reading, JSON error shape, method handling.
 *
 * Why this layer exists: there is only `/api/weather` today, but the planned v2 (the AI chat and
 * search agent - PRD.md section 8, ARCHITECTURE.md section 9) adds `/api/chat`.
 * With environment reading, a uniform error shape, method rejection and JSON writing factored out,
 * adding a route is just "write a handler, register one line in _routes.ts" - rather than growing
 * one giant handler that does everything (SRP, RULES.md 1.1).
 *
 * The leading underscore matters: Vercel treats `api/_*.ts` as an imported module, not a public
 * endpoint.
 */

/** Server-side environment variables. Never add a VITE_ prefix, or they land in the client bundle. */
export interface ServerEnv {
  /** OpenWeatherMap API key */
  WEATHER_API_KEY?: string;
  /** WeatherAPI.com API key */
  WEATHERAPI_COM_KEY?: string;
  /** Anthropic API key for the AI assistant, used only in _chatProxy.ts */
  ANTHROPIC_API_KEY?: string;
  [key: string]: string | undefined;
}

export interface ApiResult {
  status: number;
  body: unknown;
  /** Cache-Control for the response. Defaults to no-store, which is the safe choice for anything
      personalised or time-sensitive. */
  cacheControl?: string;
}

/**
 * The core logic of one route: take a request URL and the environment, return a status and a JSON
 * body. Deliberately not taking req/res is what lets the same handler serve both a Vercel function
 * and the Vite dev server - and what makes it straightforward to test.
 */
export type ApiRouteHandler = (requestUrl: string, env: ServerEnv) => Promise<ApiResult>;

/**
 * A route that needs the request body and headers rather than just the URL.
 *
 * The weather routes are pure GETs, so a URL is all they need. The assistant is a POST carrying a
 * conversation, and it inspects Origin for its abuse checks - so it gets a slightly richer input.
 * Keeping this as a second type rather than widening ApiRouteHandler means the simple routes stay
 * simple, and a handler's signature still states exactly what it depends on.
 */
export type ApiBodyRouteHandler = (
  request: { body: unknown; headers: Record<string, string | string[] | undefined> },
  env: ServerEnv,
) => Promise<ApiResult>;

/** The uniform error shape: { code, message }. `code` is for programmatic handling, `message` is
    safe to show to the user as-is. */
export function jsonError(status: number, code: string, message: string): ApiResult {
  return { status, body: { code, message }, cacheControl: 'no-store' };
}

/** Read the server-side environment. Centralised here so no route reaches for process.env (DRY). */
export function readServerEnv(): ServerEnv {
  return process.env as ServerEnv;
}

/** Structural types for the Vercel/Node req and res, so no @vercel/node dependency is needed purely
    for typing (KISS) */
export interface ServerlessRequest {
  url?: string;
  method?: string;
  /** Vercel parses JSON bodies for us; the dev middleware does the same before calling through */
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

export interface ServerlessResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

export function writeApiResult(res: ServerlessResponse, result: ApiResult): void {
  res.statusCode = result.status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', result.cacheControl ?? 'no-store');
  // These endpoints serve only the same-origin client, so CORS headers are deliberately absent.
  // If cross-origin access is ever needed, list the allowed origins explicitly here - never use *.
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(result.body));
}

/**
 * Wrap an ApiRouteHandler into the default export a Vercel serverless function expects.
 * It handles method checking, environment injection and uncaught exceptions, which reduces each
 * route file to a single line.
 */
export function createJsonEndpoint(handler: ApiRouteHandler, allowedMethods: string[] = ['GET']) {
  return async function endpoint(req: ServerlessRequest, res: ServerlessResponse): Promise<void> {
    if (req.method && !allowedMethods.includes(req.method)) {
      writeApiResult(res, jsonError(405, 'method_not_allowed', `Only ${allowedMethods.join(' / ')} requests are accepted`));
      return;
    }

    try {
      writeApiResult(res, await handler(req.url ?? '/', readServerEnv()));
    } catch {
      // Never return the raw exception: a stack trace can carry environment detail
      writeApiResult(res, jsonError(500, 'internal_error', 'The server hit an unexpected error. Please try again shortly.'));
    }
  };
}

/**
 * The body-taking counterpart of createJsonEndpoint.
 *
 * Vercel parses a JSON body onto req.body; the local dev middleware in vite.config.ts does the same
 * before delegating, so both environments hand the handler the same thing.
 */
export function createJsonBodyEndpoint(handler: ApiBodyRouteHandler, allowedMethods: string[] = ['POST']) {
  return async function endpoint(req: ServerlessRequest, res: ServerlessResponse): Promise<void> {
    if (req.method && !allowedMethods.includes(req.method)) {
      writeApiResult(
        res,
        jsonError(405, 'method_not_allowed', `Only ${allowedMethods.join(' / ')} requests are accepted`),
      );
      return;
    }

    try {
      writeApiResult(res, await handler({ body: req.body, headers: req.headers ?? {} }, readServerEnv()));
    } catch {
      writeApiResult(
        res,
        jsonError(500, 'internal_error', 'The server hit an unexpected error. Please try again shortly.'),
      );
    }
  };
}
