# WearCast engineering conventions (RULES)

These are WearCast's engineering conventions, built around **SOLID, DRY and KISS**. Every rule here
has to stay consistent with the layering in `ARCHITECTURE.md`: this document explains *why* things
are split the way they are, `ARCHITECTURE.md` describes *what* the folders and data flow actually
look like.

## 1. What SOLID means concretely in WearCast

### 1.1 SRP (Single Responsibility Principle)

Each module does one thing, matching the layers in `ARCHITECTURE.md`:

- **Fetching weather data**: only calls the third-party API and converts the raw response into the
  Domain format (`data/adapters/OpenWeatherMapAdapter.ts`). It knows nothing about caching, and
  nothing about how outfit advice is computed.
- **Caching**: only answers "is this cached, and has it expired?"
  (`data/cache/LocalStorageWeatherCache.ts`). It does not know which API the data came from.
- **Outfit advice logic**: only computes advice from weather data
  (`domain/usecases/GenerateOutfitSuggestion.ts`). It is a pure function — no network, no storage, no
  UI.
- **UI rendering**: only draws data that has already been computed
  (`presentation/components/OutfitSuggestionCard.tsx`). Component code never contains logic like
  "if temperature < 10, show a coat".

Forbidden: calling `fetch()` against a weather API directly inside a React component, or computing
outfit advice inside an API adapter.

### 1.2 OCP (Open/Closed Principle)

Add features by **extending**, not by **modifying** existing code:

- **Adding a weather provider** (swapping OpenWeatherMap for WeatherAPI.com, or running both): add a
  new adapter implementing the `WeatherApiClient` interface (such as `WeatherApiComAdapter.ts`). The
  `GetForecastForCity` use case and every Application/Presentation file stay untouched.
- **Adding an outfit rule** (for example "high humidity, suggest moisture-wicking fabrics"):
  `GenerateOutfitSuggestion` is organised as a list of rules, each an independent function taking
  weather data and returning advice or `null`. Adding a rule means adding one entry to that list, not
  editing the predicates of existing rules.

### 1.3 LSP (Liskov Substitution Principle)

Every `WeatherApiClient` implementation (`OpenWeatherMapAdapter`, `WeatherApiComAdapter`) must be
interchangeable without changing the behaviour of anything above it (`GetForecastForCity`, the
Application stores):

- Every adapter returns the same `WeatherForecast` shape (the Domain type), even when the two
  third-party APIs use completely different field names, units and structures.
- When a provider limitation makes a field unavailable (a free tier without feels-like temperature,
  say), the adapter returns an explicit `undefined`/`null` — never fabricated data, and never an
  exception that breaks the caller's flow.
- No adapter may require the caller to special-case it. `if (provider === 'openweathermap') {...}`
  must never appear in the Domain or Application layers.

### 1.4 ISP (Interface Segregation Principle)

Interfaces stay small and purpose-specific, so no implementer is forced to implement methods it does
not need:

- `WeatherApiClient`: weather queries only.
- `GeolocationProvider`: geolocation only, separate from weather queries. An adapter that only
  fetches weather is not forced to implement location methods.
- `FavoriteCitiesRepository`: reading and writing the saved-city list only, separate from
  `WeatherCache` (which only caches weather), even though both are backed by localStorage today.

### 1.5 DIP (Dependency Inversion Principle)

High-level modules depend on abstractions, not implementations:

- `GenerateOutfitSuggestion` (a Domain use case) and the Presentation components depend only on
  `WeatherForecast` (a Domain data structure) and `WeatherApiClient` (a Domain interface). They
  **never import** a vendor SDK or a raw third-party response type.
- The Application-layer Zustand store decides which adapter to use at initialisation time via
  dependency injection (driven by `VITE_WEATHER_PROVIDER`). Domain use cases neither know nor need to
  know which provider is active.
- The payoff: switching providers, or substituting a mock adapter in tests, requires no change to a
  single line of Domain or Presentation code.

## 2. DRY (Don't Repeat Yourself)

Logic that is easy to duplicate in this codebase, and where it must live instead:

| Easily duplicated logic | Single home | Notes |
|---|---|---|
| Temperature unit conversion (C/F) | `src/shared/temperature.ts` | Every component that displays a temperature calls the same converter. Writing `* 9/5 + 32` inline is forbidden. |
| Date/time formatting | `src/shared/dateFormat.ts` | Forecast dates and cache-timestamp checks share one set of helpers. |
| The city data structure | `src/domain/entities/City.ts` | Every layer (list, search, detail) uses the same `City` type. No layer defines its own near-identical city shape. |
| The default city list (Hsinchu, Melbourne) | `src/shared/constants.ts` | Defined once. `ManageFavoriteCities` initialisation and any "reset to defaults" feature both reference this constant. |
| Environment variable reads | `src/config/env.ts` | Calling `import.meta.env.XXX` from multiple files is not allowed. |
| Outfit rule thresholds (what counts as "cold") | The constants block at the top of `GenerateOutfitSuggestion` | Never hardcode the same number inside several rule functions. |

## 3. KISS (Keep It Simple, Stupid)

This is a **small personal project**. Things it deliberately does not do:

- No microservices. The whole app is a front-end SPA/PWA plus a thin serverless proxy that exists
  purely to keep API keys off the client.
- No heavyweight DI container (InversifyJS and friends). Constructor parameters and factory functions
  achieve DIP perfectly well at this size.
- No i18n framework. The UI has two languages (English and Traditional Chinese), and all copy lives
  in one module (`src/presentation/strings.ts`) as two dictionaries of the same TypeScript type, so a
  missing key is a compile error. A tiny Zustand store picks the language; i18next would add a
  dependency and configuration without buying anything at this size.
- No 100% coverage target. Tests focus on the Domain rules (see section 6).
- No heavyweight state framework beyond Zustand (no Redux + Redux-Saga). Zustand is sufficient here.
- Good abstractions are "just enough": interfaces are split to serve real, known extension points
  (multiple weather providers, multiple outfit rules), not hypothetical ones that may never arrive.

## 4. Naming conventions

- File names: PascalCase for components, classes and types (`CityCard.tsx`, `WeatherForecast.ts`);
  camelCase for utility modules (`dateFormat.ts`).
- Types and interfaces: no `I` prefix (`WeatherApiClient`, not `IWeatherApiClient`), following normal
  TypeScript convention.
- Use cases: start with a verb and state the intent — `GetForecastForCity`,
  `GenerateOutfitSuggestion`.
- Constants: SCREAMING_SNAKE_CASE (`DEFAULT_FAVORITE_CITIES`).

## 5. Directory organisation

- Follow the folder structure in `ARCHITECTURE.md` section 3: **organised by layer, not by feature.**
  Feature-based splitting is over-engineering at this project's size.
- For every new file, ask first: is this Domain (rules), Data (external access), Application (state)
  or Presentation (UI)? Putting a file in the wrong layer corrupts the dependency direction — a
  Domain file importing a React component is the clearest warning sign.

## 6. Testing philosophy

- **Must be tested**: `domain/usecases/GenerateOutfitSuggestion.ts` and its rule list. This is the
  product's core value, a logic error directly degrades the user experience, and being a pure
  function makes tests cheap and high-return.
- **Should be tested**: the helpers under `shared/` (temperature conversion, date formatting), where
  boundary values are easy to get wrong (0 degrees, negative temperatures, day rollovers).
- **Not mandatory**: Presentation components and styling. Visual verification is the primary check
  for a project this size, avoiding the maintenance cost of extensive UI tests (per KISS). Component
  tests still exist where they caught real bugs.
- Vitest is the test framework. Tests live under `tests/`, mirroring the layer structure of `src/`.

## 7. Commit message style

Simplified Conventional Commits: `<type>: <description>`.

**All commit messages, branch names and pull request text are written in English**, along with every
other artefact that lands on GitHub. This project is part of a public portfolio; a reader who cannot
read the commit history cannot evaluate the work.

- `feat: add city search`
- `fix: correct forecast dates shifted by the Melbourne timezone`
- `refactor: split outfit advice into an independent rule list`
- `docs: update the folder structure in ARCHITECTURE`
- `test: cover the hot-weather outfit advice path`

Common types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`. There is no enforced length or
mandatory body, but the subject line should say *what was done*, not *which file changed*.
