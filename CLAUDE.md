# CLAUDE.md — WearCast

Guidance for Claude Code when working in this repository.

## What this project is

WearCast: a personal weather app whose core value is "forecasts for your saved cities" plus "outfit
advice generated automatically from those conditions". Non-commercial, single user (the developer).

## Language conventions

**Everything that lands on GitHub is written in English** — commit messages, branch names, pull
request titles and bodies, code comments, and these planning documents. The UI ships in
English and Traditional Chinese: the first visit follows the browser language (any `zh*` gets
Chinese, everything else English), the header switch flips it, and a saved choice wins over
detection. All user-facing copy lives in `src/presentation/strings.ts`, one typed dictionary per
language, read through `useStrings()` (`src/presentation/hooks/useLocale.ts`). Add every key to both
dictionaries.

## Tech stack summary

The full selection and reasoning is in `ARCHITECTURE.md` section 1 and is not repeated here. In
short: React + TypeScript + Vite (PWA), Zustand for state, localStorage for persistence. The layered
architecture (Presentation / Application / Domain / Data) is described in `ARCHITECTURE.md`
sections 2 and 3.

## Current status

- MVP, v1.1 and v1.2 features are all implemented (see `PRD.md` section 7) and have been exercised
  manually in a browser.
- Common commands:
  - Install dependencies: `npm install`
  - Start development: `npm run dev` (includes the `/api/weather` proxy — `vercel dev` is not needed)
  - Build (with TypeScript type checking): `npm run build`
  - Type check only: `npm run typecheck`
  - Tests (Vitest): `npm run test` (once) / `npm run test:watch` (watch mode)
  - Lint: `npm run lint` (oxlint)
  - Colour contrast check: `npm run contrast`
  - Preview the build output: `npm run preview`
  - Regenerate PWA icons: `npm run icons` (only needed after changing `public/favicon.svg`)
- **The default weather provider is Open-Meteo, which needs no API key at all.** OpenWeatherMap and
  WeatherAPI.com remain available via `VITE_WEATHER_PROVIDER`. `WEATHER_API_KEY` is still needed for
  city search, which runs through OpenWeatherMap's geocoding API regardless of provider - Open-Meteo
  has no reverse geocoding endpoint, and geocoding is deliberately separate from the weather
  interface (ISP).
- **API keys are always server-side environment variables, with no `VITE_` prefix** — used by the
  reverse proxy in `api/weather.ts`. The client never holds a key. Setup instructions are in
  `README.md` and `DEPLOY.md`.
- Without a key, set `VITE_USE_MOCK_WEATHER=true` (development mode only) to render the UI from
  fixtures.
- Verified end-to-end against the real OpenWeatherMap API locally: the `/api/weather` proxy returns
  live data, and the key string was confirmed absent from the `dist/` bundle. **Not deployed to
  Vercel yet.** Other known limitations are listed in the README.
- The UV outfit rules now fire against live data, because Open-Meteo supplies a UV index.
  OpenWeatherMap's free tier still does not, so switching back to it silently disables those three
  rules - `uvIndex` becomes `undefined` and, per the "missing is missing" rule, nothing is invented.
- **Clock times render in the city's timezone, not the viewer's.** `WeatherForecast.utcOffsetSeconds`
  carries the offset and `formatClockTime` / `formatHour` honour it. Getting this wrong showed
  Melbourne's 06:30 sunrise as 04:30 to a viewer in Taipei, which is a core correctness bug for an
  app built around watching two cities at once.
- Test coverage: Domain, shared, Data (both adapters plus geolocation), Presentation components, and
  the `api/` reverse proxy and its shared skeleton. `tests/` mirrors the layer structure of `src/`.
- The forecast drills down three levels: city list -> city -> one day (`/city/<id>/day/<date>`).
  The day view filters the hourly entries already in the store rather than fetching again, and draws
  them as a hand-written inline SVG chart (`HourlyChart`). `WeatherForecast.hourly` therefore holds
  every hour the provider returned, not just the next 24.
- The layout is full-page responsive (sidebar + main content); breakpoints and regions are defined in
  `DESIGN.md` section 3.0. **Before changing anything in the wide-screen layout, confirm the
  single-column flow below 1024px does not regress** — that is the primary PWA use case.
- **The AI assistant is implemented** (`/api/chat`, `ChatPanel`). It uses the Anthropic Messages API
  with tool calling; the model never fetches anything itself. `docs/AI_ARCHITECTURE.md` is the
  walkthrough - read it before changing anything in `api/_chatProxy.ts` or `api/_chatTools.ts`.
  - `ANTHROPIC_API_KEY` is server-side only, like every other key. Without it the endpoint returns
    503 and the rest of the app is unaffected.
  - **This endpoint costs real money per request.** Five protection layers are documented in
    `docs/AI_ARCHITECTURE.md` section 7, and two of them are per-instance rather than global - a
    known limitation, with the Anthropic workspace spend limit as the actual backstop. Do not remove
    a guard without reading that section.
  - `tsconfig.node.json` includes `src/domain` on purpose: the assistant's tools call the same
    `generateOutfitSuggestion` the UI does, so the two cannot give different advice.
- **Not built yet**: streaming replies, conversation persistence, shared-state rate limiting, and a
  retrieval corpus. Reasons in `docs/AI_ARCHITECTURE.md` section 9.

## Engineering conventions (referenced, not restated)

- Before writing any code, check it against the concrete SOLID / DRY / KISS rules in `RULES.md`. That
  document gives examples specific to this project rather than abstract theory.
- Which layer a file belongs to, the folder structure, and the direction of data flow are all
  governed by `ARCHITECTURE.md`. Decide whether a new file is Domain, Data, Application or
  Presentation before creating it.
- If a change would make one layer depend on a layer it should not (for example a Domain file
  importing React or an API SDK), treat that as an architectural violation and revisit the design
  rather than pushing the change through.

## Core selling points — take care when changing these

1. **Default saved cities**: Hsinchu (Taiwan) and Melbourne (Australia), defined in
   `src/shared/constants.ts` (see `ARCHITECTURE.md`). No refactor of the saved-city list may drop
   these two defaults, and the list logic must always keep at least one city. The list is also
   capped at `MAX_SAVED_CITIES` (same file), enforced in `ManageFavoriteCities.add` with a typed
   result; over-cap lists saved before the cap are never trimmed (`DESIGN.md` 3.1).
2. **Outfit advice generation**: `domain/usecases/GenerateOutfitSuggestion.ts` is a pure list of rule
   functions. When changing behaviour, prefer **adding a rule** over modifying the predicate of an
   existing one (this mirrors the OCP section of `RULES.md`), and add the matching unit test.

## Handling secrets

- **API keys must never use a `VITE_` prefix.** Vite compiles `VITE_`-prefixed variables into the
  client JS bundle, where anyone can read them from DevTools after deployment. Keys always use
  unprefixed server-side variables (`WEATHER_API_KEY`, `WEATHERAPI_COM_KEY`) and are read only in
  `api/_weatherProxy.ts`.
- `src/config/env.ts` holds only publishable configuration (such as `VITE_WEATHER_PROVIDER`) and no
  longer carries any key.
- When adding a weather provider, register its key in the `PROVIDERS` table in
  `api/_weatherProxy.ts`. A client-side adapter must never hold a key or call a third-party API
  directly.
- **Never** hardcode an API key in source, commit one to version control, or paste a real key into a
  documentation example. `.env` must stay in `.gitignore`.

## Where to add things (mirrors ARCHITECTURE.md)

| Goal | Where it goes / which interface to follow |
|---|---|
| Add a weather API provider | Add an adapter under `src/data/adapters/` implementing the `WeatherApiClient` interface (`src/domain/interfaces/WeatherApiClient.ts`) — `WeatherApiComAdapter.ts` is a worked example. Add its endpoint and key to the `PROVIDERS` table in `api/_weatherProxy.ts`, and one line to `resolveWeatherApiClient` in `useWeatherStore`. Domain use cases stay untouched. |
| Add an outfit rule | Add a rule function to the list in `GenerateOutfitSuggestion`, and a matching test in `tests/domain/`. |
| Add a screen or component | Put it in `src/presentation/pages/` or `src/presentation/components/` and read data through Application-layer stores/hooks. Never call an API or touch localStorage directly. |
| Add saved-city functionality (such as sorting) | Domain logic in `domain/usecases/ManageFavoriteCities.ts`, persistence in `data/repositories/LocalStorageFavoriteCitiesRepository.ts`. |
| Change visual styling or colours | Check `DESIGN.md` first for an existing token or component rule, so new styles stay consistent with what is already there. |
| Add a route | Add it to `<Routes>` in `src/App.tsx`, with a thin route component translating URL parameters into page props. Page components stay unaware of the router so their tests do not need one. |
| Add a server-side route (such as a future `/api/chat`) | Add `api/_<name>Proxy.ts` exporting an `ApiRouteHandler`, add `api/<name>.ts` wrapping it with `createJsonEndpoint`, and add one line to `api/_routes.ts`. Neither `vite.config.ts` nor the existing routes need changes. |
| Deployment, environment variables, domain setup | See `DEPLOY.md`. |
