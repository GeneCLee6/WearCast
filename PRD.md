# WearCast product requirements (PRD)

## 1. Overview and goal

**WearCast** is a personal weather app whose value is not presenting meteorological data, but
translating it into the question the user actually has: **what should I wear today, and do I need an
umbrella?**

The name combines "Wear" and "Forecast", which is the positioning exactly: a tool whose primary
output is outfit advice and whose input happens to be a weather forecast - not another data
dashboard.

Goal: within seconds of opening the app, answer both "what is the weather in my cities" and "what
should I wear", without the user having to interpret raw temperatures and precipitation percentages
themselves.

## 2. Target user

- A personal project with a single user (the developer). Not a commercial product.
- Context: living and working in Hsinchu, Taiwan, with family and business contacts in Melbourne,
  Australia - so both locations need watching, both to decide what to wear and to know when to tell
  someone else to take a jacket or an umbrella.
- Multi-tenancy, multiple accounts and data isolation between users are explicitly not requirements.

## 3. Core functional requirements

### 3.1 Saved city list

- Default cities, present on first launch and never reducible to zero:
  - Hsinchu, Taiwan
  - Melbourne, Australia
- The user can:
  - **Add** a city by searching its name (resolving to coordinates).
  - **Remove** a city, including the defaults, as long as at least one city remains.
  - **Reorder** cities to control the list order.
- The list must be **persisted locally** so customisations survive a reload or app restart.

### 3.2 Forecast display

- **Current conditions**: temperature, condition (text plus icon), precipitation probability,
  humidity, wind speed, and feels-like temperature where the provider supplies it.
- **Multi-day forecast**: seven days, each with at least a high/low, a condition icon, and a
  precipitation probability.
- The list page shows a current-conditions summary card per city; opening a city reveals the full
  forecast and detail.

### 3.3 Outfit advice generator

Rule-based logic (not AI generation) turning weather data into concrete advice.

**Decision inputs:**

| Factor | Notes |
|---|---|
| Temperature band | Graded from the current temperature and the day's high/low |
| Precipitation probability | Whether rain gear is needed |
| Wind speed | Whether a windproof layer is needed |
| Humidity | High humidity with high temperature suggests breathable fabrics |
| Day-to-night swing | Warm afternoons with cool evenings need a layer to carry |
| UV index, where the provider supplies it | Whether sun protection is advised |

**Example outputs:**

| Situation | Advice |
|---|---|
| 15-20 °C, rain probability above 60% | A light jacket and an umbrella |
| Above 30 °C, clear, high UV | Short sleeves, sunscreen, sunglasses, keep drinking water |
| Below 10 °C with strong wind | A heavy or windproof coat, and a scarf |
| 20-26 °C, dry, light wind | Everyday clothes, no jacket needed |
| Day-to-night swing above 8 °C | Dress in layers that can come off during the day |

- Every piece of advice pairs with an icon (see `DESIGN.md`).
- The rules must be centrally defined, testable, and extensible: adding a rule must not require
  editing an existing one (see the OCP section of `RULES.md` and the Domain layer in
  `ARCHITECTURE.md`).

### 3.4 Third-party weather API

- Not locked to one vendor. Candidates: **OpenWeatherMap**, **WeatherAPI.com** - both have free
  tiers sufficient for personal use.
- Requirements:
  - The API key is configured through `.env`, never hardcoded, and never reaches the client.
  - Basic **rate-limit protection**: repeated lookups for the same city within a short window are
    served from cache, so the free tier is not exhausted.
  - The provider must be replaceable without affecting anything above the Data layer (see the
    `WeatherApiClient` interface in `ARCHITECTURE.md`).

### 3.5 Nice to have (does not gate MVP acceptance)

- Celsius / Fahrenheit toggle.
- Dark mode, following the system setting or toggled manually.

## 4. Non-functional requirements

| Area | Requirement |
|---|---|
| Caching | Cache a city's weather for 10-30 minutes. On start, read the cache first and refresh only when needed. |
| Offline behaviour | With no network, show the last successful data marked "may be out of date" - never a blank screen or a hard error. |
| Error handling and degradation | On API failure (timeout, quota, server error): show cached data with a notice. With no cache at all, show an explicit error and a retry button. Never crash, never a white screen. |
| Performance target | With a warm cache, under 2 seconds from opening the app to seeing the saved cities' weather. |
| Refresh policy | Manual refresh, plus one automatic refresh when the app returns to the foreground with an expired cache. No background polling. |

## 5. Explicitly out of scope (v1)

- User accounts, login, cloud sync.
- Social features and sharing.
- Live radar or animated precipitation maps.
- A full i18n framework. The UI ships in English and all copy is centralised in one module, but no
  locale-switching machinery is built until a second language actually exists.
- Push notifications ("it will rain tomorrow").
- Multi-user or multi-device synchronisation.

## 6. Success criteria

- Saved-city weather appears on the list page within **2 seconds** when cached.
- Outfit advice subjectively matches how the weather actually feels across typical temperature, rain
  and wind situations. Day-to-day verification by the developer is sufficient; no quantitative A/B
  testing.
- Add, remove and reorder all persist correctly, and the list is identical after a restart.
- Normal daily use (opening the app a few times a day) never exceeds the free API tier.

## 7. Development phases

1. **MVP**: saved-city list with the Hsinchu and Melbourne defaults, current conditions plus a 7-day
   forecast, basic outfit rules (temperature, rain, wind), one API provider, localStorage
   persistence, basic error handling and caching.
2. **v1.1**: complete the add/remove/reorder UI, extend the outfit rules (humidity, day-to-night
   swing, UV), dark mode.
3. **v1.2**: Celsius/Fahrenheit toggle, a second provider adapter (proving the architecture really is
   replaceable), shareable per-city deep links via react-router, and the full-page responsive layout
   (sidebar plus main content, see `DESIGN.md` 3.0).
4. **v1.3**: Open-Meteo as the default provider (hourly data, UV, longer forecast, no API key),
   clock times rendered in each city's timezone, and a three-level forecast drill-down with an
   hourly temperature chart.
5. **v2**: the AI assistant - see section 8. Implemented, apart from the items listed in
   `docs/AI_ARCHITECTURE.md` section 9 (streaming, persistence, shared-state rate limiting).

## 8. v2 plan: AI chat and search agent

> Status: **implemented.** The plan below was written before the work started; it is kept as the
> record of what was intended. `docs/AI_ARCHITECTURE.md` describes what was actually built, and
> `ARCHITECTURE.md` section 9 covers where each piece lives.

### 8.1 Motivation

WearCast currently outputs rule-based advice. That is predictable, testable, free to run and works
offline, so **the rule engine will not be replaced by AI - it becomes one of the AI's data sources.**
What rules cannot do is answer open-ended questions:

- "What should I wear in Melbourne tomorrow?" (crosses cities and dates)
- "Which day this week is best for being outdoors?" (compares several days and explains why)
- "I only packed one jacket - is that enough?" (reasoning with a personal constraint)

v2 fills that gap: ask in plain language, and get an answer **grounded in the actual forecast data**.

### 8.2 Functional requirements (draft)

| Feature | Notes |
|---|---|
| Live chat | A side panel with streaming responses. Conversation history is kept locally. |
| Grounding in forecast data | Answers must come from the `WeatherForecast` and `OutfitSuggestion` the app already holds. Temperatures and probabilities are never invented. |
| City and date resolution | Identify which city and which day a question refers to, triggering the existing search and forecast lookups when needed. |
| Cited sources | State which city and which data timestamp an answer relies on, so the user can judge freshness. |
| Degradation | When the LLM is unavailable or unconfigured, fall back to the rule-based advice. The app must not break. |
| Abuse and cost protection | The endpoint bills real money per request. It enforces an origin check, a per-IP rate limit, a global daily budget, and a per-reply token cap, and degrades to a demo mode when the budget is spent. |

### 8.3 Still out of scope in v2

- No user accounts and no cloud conversation sync (continuing section 5).
- AI does not replace the rule-based advice. The rule engine is stable, free and testable, and is the
  source the answers are grounded in.
- No LLM call from the client. The key would leak, for the same reason as section 5 of
  `ARCHITECTURE.md`.
- **No RAG and no vector database for forecast data.** Retrieval exists to find relevant passages in
  a corpus too large for the context window; one city's forecast is a few kilobytes. Semantic
  similarity also cannot answer "which day is coldest" - that is arithmetic over structured data, and
  retrieval would hand the model partial fragments to compute on. Typed tool calls returning exact
  JSON are the correct mechanism. RAG would only earn its place alongside a real text corpus, such as
  fabric and layering guidance that could explain *why* a recommendation is made.

### 8.4 Impact on the current design (already handled)

- **Layout**: `DESIGN.md` 3.0 already reserves the chat panel region, so adding the panel needs no
  layout rewrite.
- **Server side**: `api/` already has a shared skeleton (`_serverless.ts` plus `_routes.ts`), so
  adding `/api/chat` means one handler and one line in the route table, with the LLM key staying
  server-side exactly like the weather key.
