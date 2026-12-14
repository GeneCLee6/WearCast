# WearCast

A personal weather app: forecasts for your saved cities, outfit advice generated from the actual
conditions, and an AI assistant that answers weather questions using only data it has looked up.

**Live demo: [wearcast-app.vercel.app](https://wearcast-app.vercel.app)**

![WearCast on desktop: saved cities, a 24-hour temperature curve, the 7-day forecast, what to wear, and the AI assistant answering a question](docs/images/wearcast-desktop.jpg)

**Highlights**

- **Grounded AI assistant.** Claude answers through tool calls (`get_forecast`, `get_outfit_advice`)
  against the same domain logic the UI renders, so it never states a temperature it has not fetched.
- **Cost protection on a public endpoint.** Origin check, per-IP rate limit, a daily request budget
  and a `max_tokens` cap; the API key never reaches the browser.
- **Clean architecture.** Swappable weather providers (Open-Meteo, OpenWeatherMap, WeatherAPI.com)
  behind one interface, with no change to the domain or presentation layers.
- **One-screen desktop layout.** Nothing scrolls on desktop; the assistant is always in view.

Full specifications live in the planning documents: [`PRD.md`](PRD.md) (product requirements),
[`ARCHITECTURE.md`](ARCHITECTURE.md) (technical architecture), [`RULES.md`](RULES.md) (engineering
conventions), [`DESIGN.md`](DESIGN.md) (visual design), [`CLAUDE.md`](CLAUDE.md) (guidance for AI
collaborators).

## Tech stack

React + TypeScript + Vite (PWA), Zustand for state, localStorage for persistence, Vitest for unit
tests. The reasoning behind each choice is in `ARCHITECTURE.md` section 1.

## Weather data provider: Open-Meteo

The default is **Open-Meteo** (`src/data/adapters/OpenMeteoAdapter.ts`), which needs **no API key**.
It was chosen over the OpenWeatherMap free tier because it fixes three limitations at once: genuine
hourly data instead of one entry per three hours, up to 16 forecast days instead of about five, and
a real UV index - without which three of the outfit rules could never fire on live data.

Open-Meteo has no reverse geocoding endpoint, so city search and "use my current location" still run
through OpenWeatherMap's geocoding API. That split is possible because geocoding was deliberately
kept out of the `WeatherApiClient` interface (ISP, see `RULES.md`), which is also why
`WEATHER_API_KEY` is still worth setting even on the default provider.

Set `VITE_WEATHER_PROVIDER` to `openweathermap` or `weatherapi` to switch. Two further adapters
exist, and swapping between them requires no change to the Domain or Presentation layers.

### The previous default: OpenWeatherMap

(`src/data/adapters/OpenWeatherMapAdapter.ts`)

- The free tier (Current Weather + 5 day / 3-hour Forecast) has a low barrier to entry and needs no
  credit card.
- That free forecast endpoint returns "next 5 days, one entry every 3 hours", which this project
  aggregates into daily entries. In practice that yields about 5-6 days rather than the full 7 the
  PRD asks for; 8-day daily forecasts require the paid One Call API 3.0.
- Thanks to the OCP/LSP design described in `ARCHITECTURE.md`, swapping in WeatherAPI.com or any
  other provider only means adding a new adapter under `src/data/adapters/` that implements the
  `WeatherApiClient` interface. The Domain and Presentation layers stay untouched.

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables (get an API key)

1. Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Sign up at [OpenWeatherMap](https://openweathermap.org/api) (free).
3. Create an API key on the [API keys](https://home.openweathermap.org/api_keys) page.
   - A brand new key usually takes anywhere from a few minutes to a couple of hours to activate.
     Getting a 401 at first is normal - wait and try again.
4. Put the key in `.env` as **`WEATHER_API_KEY`**.

> ⚠️ **The missing `VITE_` prefix is deliberate.**
> Vite compiles every `VITE_`-prefixed variable into the client JS bundle, so once deployed anyone
> could read the key straight out of DevTools. WearCast keeps the key server-side only: the
> `/api/weather` reverse proxy (`api/weather.ts`) adds it to the outbound request on the server, and
> the browser never sees it. See [`DEPLOY.md`](DEPLOY.md).

`.env` is listed in `.gitignore` and is never committed. **The app still opens without an API key** -
it shows a clear setup prompt rather than a blank screen or a crash.

If you do not have a key yet but want to see the UI populated with weather, add
`VITE_USE_MOCK_WEATHER=true` to `.env` to use the built-in fixtures
(`src/data/adapters/MockWeatherApiClient.ts`, development mode only).

### 3. Start the dev server

```bash
npm run dev
```

It opens on `http://localhost:5173` by default (the terminal output is authoritative).

`vite dev` does not run Vercel serverless functions, so `vite.config.ts` mounts a development
middleware that reuses the exact same proxy handler as production. **You do not need to install or
run `vercel dev`** - `npm run dev` is fully functional on its own.

### 4. Run the tests

```bash
npm run test        # run every test once
npm run test:watch  # watch mode
```

The core outfit rules (`src/domain/usecases/GenerateOutfitSuggestion.ts`), the weather fetching flow
(including caching and stale-data fallback), city list management (including the "always keep at
least one city" rule), and the temperature/date helpers all have unit tests under `tests/`.

### 5. Build and checks

```bash
npm run build     # tsc type check + vite build, output to dist/
npm run typecheck # type check only
npm run lint      # oxlint static analysis
npm run contrast  # verify every colour token meets WCAG AA
npm run preview   # preview the built output
npm run icons     # regenerate the PWA PNG icons from public/favicon.svg (only when the art changes)
```

GitHub Actions (`.github/workflows/ci.yml`) runs lint, build and test on every push and pull request.

## Deployment

[`DEPLOY.md`](DEPLOY.md) covers the full Vercel deployment steps, environment variable setup, and how
to attach a custom subdomain (`wearcast.<your-domain>`) later.

## Project structure

The layered architecture (Domain / Data / Application / Presentation / shared / config) is described
in `ARCHITECTURE.md` section 3.

## Current features

- A saved-city list (Hsinchu and Melbourne by default) with search-to-add, remove, and
  **press-and-hold drag reordering** (keyboard alternative: `Alt` + `↑`/`↓`).
- "Use my current location" adds a city from browser geolocation, with explicit messaging for denied
  permission, unsupported devices, and timeouts.
- Current conditions plus a multi-day forecast, and outfit advice from 18 rules covering temperature,
  rain, wind, humidity, day-to-night swing, and UV.
- **A three-level forecast drill-down**: the city list, then one city, then a single day at
  `/city/<id>/day/<date>` with an hourly temperature chart drawn as inline SVG.
- **Clock times render in each city's own timezone**, so Melbourne's sunrise reads as Melbourne's
  sunrise no matter where the viewer is.
- **An AI assistant** answering plain-language questions from the real forecast, with the same
  outfit rules the interface uses. See below.
- Dark/light themes and a Celsius/Fahrenheit toggle, both persisted to localStorage.
- Every city has its own URL (`/city/<id>`) so forecasts can be shared, bookmarked, and reloaded.
- Three provider adapters: Open-Meteo (default, no key), OpenWeatherMap, and WeatherAPI.com,
  selected with `VITE_WEATHER_PROVIDER`.
- **Full-page responsive layout**: on wide screens the city sidebar and the forecast content are
  visible at the same time; narrow screens keep the single-column flow. Breakpoints and layout rules
  are in `DESIGN.md` section 3.0.

## The AI assistant

Ask "what should I wear in Melbourne tomorrow?" in plain language and get an answer grounded in the
real forecast. It runs on the Anthropic Messages API with **tool calling**: the model asks for a
forecast, the server fetches it, and the answer is written from exact JSON rather than from memory.

Outfit questions call the app's own rule engine, so the assistant and the "What to wear" card can
never disagree - they are the same function.

**[`docs/AI_ARCHITECTURE.md`](docs/AI_ARCHITECTURE.md) is a full walkthrough**: one request end to
end, how tools and agent loops actually work, what "memory" means when the API is stateless, and why
RAG and a vector database are deliberately *not* used here (with the case for when they would be).

Set `ANTHROPIC_API_KEY` in `.env` to enable it. Without a key the app works exactly as before and
the assistant reports that it is unconfigured.

## Known limitations

- Forecast length depends on the provider. Open-Meteo, the default, comfortably covers 7 days and
  can go to 16. OpenWeatherMap's free tier aggregates to about 5-6, and WeatherAPI.com's to 3. No
  adapter fabricates data - a shorter forecast simply returns fewer entries.
- OpenWeatherMap's free endpoints provide neither a UV index nor a current-conditions precipitation
  probability, so those fields are `undefined` and the UV outfit rules never fire while it is the
  active provider. Open-Meteo (the default) and WeatherAPI.com both supply UV.
- Hosted on a `*.vercel.app` URL for now. The steps for attaching a custom domain are in `DEPLOY.md`
  section 3.
- No automated end-to-end tests (not worth it at this project's scale - see `ARCHITECTURE.md`
  section 7). The list page, detail page, theme toggle, unit toggle, drag reordering and deep links
  have all been exercised manually in a browser with no app errors in the console.
