# WearCast architecture

## 1. Tech stack decisions

| Area | Choice | Reasoning |
|---|---|---|
| Front-end framework | **React + TypeScript + Vite** | Mature ecosystem, quick to start. A personal project needs no SSR, and Vite's dev experience and build speed are excellent. |
| Application shape | **PWA (Progressive Web App)** | "Add to home screen" gives a phone-usable app without App Store / Google Play review and account costs. |
| State management | **Zustand** | Lighter than Redux, better suited than raw Context for cross-component weather and city-list state. Simple API, no boilerplate. |
| Local persistence | **localStorage** (wrapped in the Data layer) | The saved-city list and cached forecasts are small; IndexedDB's complexity is not justified. |
| Styling | **Plain CSS with custom-property design tokens** (`src/index.css`, `src/App.css`) | No CSS-in-JS runtime and no utility framework to learn. The token system in `DESIGN.md` gives the consistency a framework would otherwise provide. |
| Testing | Vitest | Same ecosystem as Vite, minimal configuration. |

**Why not Flutter or React Native:** browser plus installable PWA covers the actual use case
(checking the weather on a phone or laptop). No native API is needed - no background push, no native
sensors. Staying on React + TypeScript also keeps the documents, the conventions and the code in one
mental model (types are documentation) and avoids maintaining an Xcode/Android Studio toolchain.

## 2. Layered architecture (simplified Clean Architecture)

Four layers, and **dependencies always point inward** (Presentation → Application → Domain ← Data;
Domain depends on nothing):

```
┌─────────────────────────────────────────┐
│  Presentation (UI components, screens)  │
│  depends on → Application               │
└─────────────────────────────────────────┘
                 │
┌─────────────────────────────────────────┐
│  Application / ViewModel                │
│  (state, data assembly, use-case calls) │
│  depends on → Domain                    │
└─────────────────────────────────────────┘
                 │
┌─────────────────────────────────────────┐
│  Domain (entities, use cases, contracts)│
│  depends on nothing - rules only        │
└─────────────────────────────────────────┘
                 ▲
                 │ implements the interfaces (dependency inversion)
┌─────────────────────────────────────────┐
│  Data (API adapters, cache, storage)    │
│  depends on → Domain interfaces         │
└─────────────────────────────────────────┘
```

### 2.1 Presentation

- React components and screens (city list, city detail, outfit advice card, controls).
- Rendering and user interaction only. No business logic - a component never decides "below 10
  degrees means wear a coat".
- Reads already-assembled data through Application-layer hooks and stores.

### 2.2 Application / ViewModel

- Implemented as Zustand stores and custom hooks. Responsible for:
  - Calling Domain use cases (`GetForecastForCity`, `GenerateOutfitSuggestion`).
  - Assembling multi-city state, including loading and error states.
  - Deciding when to refresh (for example when the app returns to the foreground with a stale cache).
- Never calls an API or touches localStorage directly; always goes through a Domain interface.

### 2.3 Domain (the core - no framework or third-party dependencies)

**Entities:**

- `City`: id, display name, country display name, coordinates, and a user-defined sort order.
- `WeatherForecast`: current conditions and daily entries - temperature, condition code,
  precipitation probability, humidity, wind speed, timestamps.
- `OutfitSuggestion`: the advice list, each item with an icon key and a stable `reasonCode` (useful
  for debugging, and for mapping to other languages later without touching the rules).

**Use cases:**

- `GetForecastForCity(city)`: fetches current conditions and the multi-day forecast through the
  `WeatherApiClient` interface, consulting the cache first.
- `GenerateOutfitSuggestion(forecast)`: pure function from `WeatherForecast` to `OutfitSuggestion`,
  with no I/O of any kind.
- `ManageFavoriteCities`: add / remove / reorder the saved-city list, through the persistence
  interface.

**Interfaces (declared in Domain, implemented in Data):**

- `WeatherApiClient`: fetches current conditions and the forecast.
- `GeolocationProvider`: kept separate from weather lookup (see the ISP section of `RULES.md`).
- `FavoriteCitiesRepository`: `load()`, `save(cities)`.
- `WeatherCache`: `get(cityId)`, `set(cityId, data, expiresAt)`.

### 2.4 Data

- `WeatherApiClient` implementations (`OpenWeatherMapAdapter`, `WeatherApiComAdapter`), converting
  each vendor's raw response into the Domain `WeatherForecast` shape.
- `LocalStorageFavoriteCitiesRepository`: `FavoriteCitiesRepository` over localStorage.
- `LocalStorageWeatherCache`: `WeatherCache` over localStorage, including expiry checks.
- This is the only layer that knows where data physically lives or what the raw payload looks like.
  No other layer ever sees a vendor's JSON.

## 3. Folder structure

```
WearCast/
├── PRD.md
├── RULES.md
├── ARCHITECTURE.md
├── CLAUDE.md
├── DESIGN.md
├── DEPLOY.md                     # deployment steps and environment variables
├── .env.example
├── vercel.json
├── api/                          # Vercel serverless functions - the only place an API key exists
│   ├── weather.ts                # HTTP entry point
│   ├── _weatherProxy.ts          # runtime-agnostic core logic (shared with the Vite dev server)
│   ├── _serverless.ts            # shared skeleton: env, error shape, method checks
│   └── _routes.ts                # route table, consumed by both Vercel and the dev middleware
├── scripts/
│   ├── generate-icons.mjs        # PWA PNG icons from favicon.svg
│   └── check-contrast.mjs        # WCAG AA verification for every colour token
├── src/
│   ├── domain/
│   │   ├── entities/
│   │   │   ├── City.ts
│   │   │   ├── WeatherForecast.ts
│   │   │   └── OutfitSuggestion.ts
│   │   ├── interfaces/
│   │   │   ├── WeatherApiClient.ts
│   │   │   ├── GeolocationProvider.ts
│   │   │   ├── FavoriteCitiesRepository.ts
│   │   │   └── WeatherCache.ts
│   │   └── usecases/
│   │       ├── GetForecastForCity.ts
│   │       ├── GenerateOutfitSuggestion.ts
│   │       └── ManageFavoriteCities.ts
│   ├── data/
│   │   ├── adapters/
│   │   │   ├── OpenWeatherMapAdapter.ts
│   │   │   ├── OpenWeatherMapGeocoding.ts
│   │   │   ├── WeatherApiComAdapter.ts
│   │   │   ├── BrowserGeolocationProvider.ts
│   │   │   ├── MockWeatherApiClient.ts   # fixtures for development and tests
│   │   │   └── weatherProxyClient.ts     # shared helper for calling our own /api/weather
│   │   ├── cache/
│   │   │   └── LocalStorageWeatherCache.ts
│   │   └── repositories/
│   │       └── LocalStorageFavoriteCitiesRepository.ts
│   ├── application/
│   │   └── stores/
│   │       ├── useFavoriteCitiesStore.ts
│   │       ├── useWeatherStore.ts
│   │       └── useApiStatusStore.ts
│   ├── presentation/
│   │   ├── pages/
│   │   │   ├── CityListPage.tsx
│   │   │   └── CityDetailPage.tsx
│   │   ├── components/
│   │   │   ├── CityCard.tsx
│   │   │   ├── AddCityForm.tsx
│   │   │   ├── ForecastList.tsx
│   │   │   ├── HourlyStrip.tsx
│   │   │   ├── ConditionStats.tsx
│   │   │   ├── WeatherIcon.tsx
│   │   │   └── OutfitSuggestionCard.tsx
│   │   ├── hooks/
│   │   │   ├── useOutfitSuggestion.ts
│   │   │   ├── useTheme.ts
│   │   │   ├── useTemperatureUnit.ts
│   │   │   └── useDragReorder.ts
│   │   ├── strings.ts            # every user-facing string, in one module
│   │   └── weatherVisuals.ts     # condition → gradient / icon mapping (no React imports)
│   ├── shared/
│   │   ├── temperature.ts        # Celsius/Fahrenheit conversion, centralised (DRY)
│   │   ├── dateFormat.ts         # date and time formatting, centralised (DRY)
│   │   └── constants.ts          # default cities and other constants
│   └── config/
│       └── env.ts                # publishable configuration only - never a key
└── tests/                        # mirrors the layer structure of src/
    ├── domain/
    ├── shared/
    ├── data/
    ├── presentation/
    └── api/
```

## 4. Data flow

1. The app starts. The Application layer loads the saved-city list through
   `FavoriteCitiesRepository` (seeded with Hsinchu and Melbourne).
2. For each city, the Application layer calls the `GetForecastForCity(city)` use case.
3. `GetForecastForCity` consults `WeatherCache` first:
   - Cache valid → return it directly.
   - Cache missing or expired → fetch through `WeatherApiClient` (in practice one of the adapters),
     write the result to the cache, and return it.
4. The Application layer passes the resulting `WeatherForecast` to `GenerateOutfitSuggestion` to
   compute an `OutfitSuggestion`.
5. The Presentation layer reads the assembled data (weather plus advice) from the store and renders
   the city cards and detail page.
6. If the fetch in step 3 fails, `GetForecastForCity` returns the last cached data with a stale flag,
   and the Presentation layer shows a degraded-state notice (section 6).

## 5. API keys and configuration

**The governing fact: `VITE_`-prefixed variables are compiled into the client bundle and are
therefore public.** Configuration is split accordingly:

| Category | Examples | Read in | Notes |
|---|---|---|---|
| Secret (API keys) | `WEATHER_API_KEY`, `WEATHERAPI_COM_KEY`, `ANTHROPIC_API_KEY` | `api/` (server side) | **No** `VITE_` prefix. The client can never obtain these. |
| Non-secret (behaviour) | `VITE_WEATHER_PROVIDER`, `VITE_USE_MOCK_WEATHER` | `src/config/env.ts` | Being readable is harmless. |

- The browser never calls a third-party weather API directly. It calls the same-origin
  `/api/weather` reverse proxy (`api/weather.ts`, with the logic in `api/_weatherProxy.ts`), which
  adds the key server-side before forwarding. Client adapters therefore **hold no key at all**, and
  neither the `WeatherApiClient` interface nor the Domain layer is affected.
- When the client needs to know whether a key is configured (to show the setup prompt), it asks
  `/api/weather?op=status`, which answers with booleans only and never echoes a key.
- `.env.example` at the repository root is the template and contains no real key.
- `.env` is in `.gitignore` and **must never be committed**.
- `src/config/env.ts` is the single place that reads client environment variables and exposes a typed
  configuration object, so no other module touches `import.meta.env` (DRY).
- Deployment and the concrete environment variable steps live in `DEPLOY.md`.

## 6. Error handling and caching

| Situation | Handling |
|---|---|
| Cache lifetime | 15-30 minutes. A request only reaches the API once the cache has expired. |
| API timeout or server error | Return the last cached data if present, flagged `isStale: true`; the UI shows "this data may be out of date". |
| Quota exhausted (429 and similar) | Same degraded path, with a message saying the API limit was reached, so the app stops retrying and burning quota. |
| No cache and the API fails | An explicit error message with a retry button. Never a blank screen or an uncaught exception. |
| A searched city returns nothing | Ask the user to check the name. Never write an invalid city into the list. |

## 7. Testing strategy

- **Must be unit tested**: the Domain layer (especially the `GenerateOutfitSuggestion` rules) and the
  helpers under `shared/` (temperature conversion, date formatting). These are pure functions - the
  cheapest and most valuable things to test.
- **Should be tested**: the Data-layer adapters, using fixtures to verify that a vendor response
  converts correctly into the Domain shape. No live API calls needed.
- **Not mandatory**: Presentation components, where manual verification is the primary check per the
  KISS section of `RULES.md`. Component tests exist where they caught real regressions.
- **No E2E framework**: at this project's scale, the maintenance cost is not justified.
- **Exception - `api/` must be tested.** It is not Domain code, but it is the gatekeeper for "the API
  key never leaks". A bug there means a leaked key or stolen quota, which makes it security-critical
  (see `tests/api/weatherProxy.test.ts`).

## 8. How this maps to RULES.md

The layering here is the concrete form of the SOLID principles in `RULES.md`:

- **SRP** → the four-layer split in section 2 (fetching vs caching vs outfit logic vs UI).
- **OCP** → Data-layer adapters can be added without modifying a Domain use case;
  `GenerateOutfitSuggestion` extends through its rule list.
- **LSP** → every `WeatherApiClient` implementation must be interchangeable.
- **ISP** → `WeatherApiClient` and `GeolocationProvider` are separate interfaces.
- **DIP** → Application and Domain depend only on Domain-declared interfaces, never on a Data
  implementation (the arrow directions in sections 2.3 and 2.4).

Worked examples are in `RULES.md`.

## 9. v2 plan: where an AI chat / search agent belongs

> Status: **implemented.** This section described the intended placement before the work started,
> and the implementation followed it. `docs/AI_ARCHITECTURE.md` is the walkthrough of what exists;
> the product requirements are in `PRD.md` section 8.
>
> What was actually built, against the plan below: `ChatMessage` and `ChatCompletionClient` in
> Domain, `ServerChatAdapter` in Data, `useChatStore` in Application, `ChatPanel` in Presentation,
> and `api/_chatProxy.ts` plus `api/_chatTools.ts` on the server. The one deviation is that there is
> no `AnswerWeatherQuestion` Domain use case: the tool loop lives server-side, where the credentials
> and the weather proxy already are, so putting the orchestration in the browser would have meant a
> network round trip per tool call for no benefit. The Domain still owns the contract and the rules
> the tools call.

### 9.1 Why write this down now

WearCast is expected to grow AI chat and search. Without deciding placement first, the two easy
mistakes are: (1) calling an LLM API straight from a React component, leaking the key and scattering
business logic through the UI; and (2) reshaping the Domain layer to accommodate AI. The point of
this section is that the eventual implementation **should not require touching Domain**.

### 9.2 Placement (structurally identical to WeatherApiClient)

An LLM is just another external service, so it follows exactly the same pattern as a weather vendor:

| Layer | What gets added | Notes |
|---|---|---|
| **Domain** | `interfaces/ChatCompletionClient.ts`<br>`entities/ChatMessage.ts`<br>`usecases/AnswerWeatherQuestion.ts` | Contracts and flow only. **Imports no LLM SDK**, exactly like `WeatherApiClient`. |
| **Data** | `adapters/<vendor>ChatAdapter.ts` | Implements `ChatCompletionClient` and converts the vendor response into Domain `ChatMessage`s. Switching vendors means adding an adapter (OCP). |
| **Application** | `stores/useChatStore.ts` | Conversation history, streaming state, errors and degradation. Calls the Domain use case and injects the chosen adapter (DIP). |
| **Presentation** | `components/ChatPanel.tsx` | Renders messages and the input box. No prompt assembly, no API calls (SRP). |

Draft interface (**this file does not exist yet**):

```ts
// domain/interfaces/ChatCompletionClient.ts (future)
export interface ChatCompletionClient {
  /**
   * Send the conversation and receive a reply. An AsyncIterable supports token streaming; a vendor
   * without streaming can simply yield the whole reply once (LSP).
   */
  streamReply(messages: ChatMessage[], context: WeatherGroundingContext): AsyncIterable<string>;
}
```

The reason `GeolocationProvider` is separate from `WeatherApiClient` (ISP) applies here too:
`ChatCompletionClient` is its own interface, so a weather adapter is never forced to implement chat.

### 9.3 Key handling: reuse the section 5 proxy

An LLM key has exactly the same exposure problem as a weather key, so it takes exactly the same path.
No new mechanism is invented:

```
browser ──► /api/chat (Vercel function) ──► LLM vendor
               ▲ the server-side LLM key (no VITE_ prefix) is added here
```

`api/` was prepared for this in v1.2:

- `api/_serverless.ts`: the skeleton every route shares - environment reading (`ServerEnv`), a
  uniform `{ code, message }` error shape, HTTP method checks, exception containment, and response
  headers (deliberately no CORS).
- `api/_routes.ts`: the route table the local dev middleware mounts from.

So adding `/api/chat` is:

1. Add `api/_chatProxy.ts` exporting an `ApiRouteHandler`.
2. Add `api/chat.ts`: `export default createJsonEndpoint(handleChatProxy, ['POST'])`.
3. Add one line to `api/_routes.ts`.

Neither `vite.config.ts` nor the existing `/api/weather` needs to change (OCP). Streaming responses
(SSE or chunked) are the one genuinely new piece: `writeApiResult` is built for one-shot JSON and
needs a sibling writer, though it shares the same environment and error handling.

An LLM endpoint also needs protection a weather endpoint does not. Exhausting a free weather tier
merely stops the service; an unprotected LLM route bills real money per request. `/api/chat`
therefore also enforces an origin check, a per-IP rate limit, a global daily budget, and a per-reply
token cap.

### 9.4 Grounding: feeding forecast data to the model

Answers must be based on real data, and the app already holds it - the `WeatherForecast` in
`useWeatherStore` and the `OutfitSuggestion` computed by `GenerateOutfitSuggestion`.

The approach:

- A **Domain use case**, `AnswerWeatherQuestion`, assembles the user's question, the relevant cities'
  `WeatherForecast`, and the rule-based `OutfitSuggestion` into a `WeatherGroundingContext`, then
  hands it to `ChatCompletionClient`. That makes "what data goes in" testable pure logic rather than
  something buried in a component or a prompt string.
- **The rule engine is not replaced.** `GenerateOutfitSuggestion` output is part of the grounding, so
  the model explains, compares and answers open questions while deterministic thresholds stay with
  the rules.
- Retrieval-augmented generation is deliberately **not** used for forecast data. RAG exists to find a
  few relevant passages in a corpus too large for the context window; a city's forecast is a few
  kilobytes and fits trivially. Worse, semantic similarity cannot answer "which day next week is
  coldest" - that is arithmetic over structured data, and retrieval would return plausible-looking
  fragments the model then computes on incorrectly. Typed tool calls returning exact JSON are the
  right mechanism. RAG earns its place only if a genuine text corpus is added later (fabric and
  layering guidance, for example).
- When the LLM is unavailable or unconfigured, `useChatStore` falls back to showing the rule-based
  advice, consistent with the weather degradation strategy in section 6.

### 9.5 Layout

From 1024px the app shell is one viewport tall and three columns wide: saved cities, the weather,
and a rail that holds the condition tiles and outfit advice above the docked `ChatPanel`, so the
assistant is always on screen without scrolling the page. Below 1024px the panel becomes a fixed
launcher that opens a full-screen modal sheet. The rail lives in `App.tsx` beside the main area,
with the aside rendered by `CityDetailAside`. Details are in `DESIGN.md` 3.0.1 and 3.5.
