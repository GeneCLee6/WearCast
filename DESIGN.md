# WearCast visual design system (DESIGN)

## 1. Colour system

The colour language takes its cue from mainstream weather apps (Apple Weather, Google Weather): the
current conditions drive the dominant colour, on top of a clearly separated light and dark mode.

### 1.1 Weather condition themes (the gradient behind cards and hero areas)

Implemented as the `--gradient-*` variables in `src/index.css`, applied through
`.gradient-<condition>` classes. The mapping lives in `conditionGradientClass` in
`src/presentation/weatherVisuals.ts`.

Text on these gradients is always white. **The lighter end of every gradient must pass a 4.5:1
contrast check against white**, enforced by `npm run contrast`
(`scripts/check-contrast.mjs`) - rerun it after any colour change.

| Condition | Colour identity | Light (from → to) | Dark (from → to) |
|---|---|---|---|
| Clear (day) | Saturated azure | `#0077C8` → `#004E96` | `#0B4C86` → `#06213F` |
| Partly cloudy | Teal blue | `#12718F` → `#0E4C6E` | `#0D4C63` → `#06202C` |
| Cloudy | Blue slate | `#4E6699` → `#2E3C63` | `#2B3658` → `#151B2E` |
| Rain | Indigo | `#1E40AF` → `#172554` | `#1B2F86` → `#0C1330` |
| Thunderstorm | Violet | `#4C1D95` → `#251046` | `#2E1065` → `#140828` |
| Snow | Cool blue-grey | `#3E6E96` → `#274A6B` | `#24486B` → `#101B2A` |
| Fog | Neutral warm grey | `#5A5E6B` → `#3A3D47` | `#33363F` → `#1A1C22` |
| Windy | Deep green | `#0F6B5C` → `#08453B` | `#0A4438` → `#04201B` |
| Night (clear sky) | Deep purple | `#3B1E6E` → `#150B2E` | `#2E1B5E` → `#100A24` |
| Sunset / evening | Orange red | `#C2410C` → `#7C2D12` | `#7A2A10` → `#2A0F08` |

**Why partly cloudy, cloudy, fog and windy each get their own colour**: these are the most common
conditions. An earlier version collapsed all four into one grey gradient, so the app looked the same
most of the time and had no visual identity.

### 1.2 Neutrals, surfaces and text (light mode)

| Purpose | Token |
|---|---|
| Page background | `#EEF3FB` |
| Card surface | `#FFFFFF` |
| Sunken surface (inputs, track backgrounds) | `#E2EAF6` |
| Primary text | `#0F172A` |
| Secondary text | `#475569` |
| Muted text | `#5B6878` |
| Borders and dividers | `#DDE5F2` |
| Primary accent | `#0B6FCE` |
| Warm secondary accent (small highlights) | `#C2410C` |
| Danger / error | `#B42318` |

### 1.3 Neutrals, surfaces and text (dark mode)

Dark mode is designed independently, not derived by inverting light mode. The base leans deep blue
rather than neutral black, so the weather gradients layered on top keep a sense of atmosphere.

| Purpose | Token |
|---|---|
| Page background | `#080C18` |
| Card surface | `#141B2F` |
| Sunken surface | `#05090F` |
| Primary text | `#E8EEF9` |
| Secondary text | `#A7B4CC` |
| Muted text | `#8593AE` |
| Borders and dividers | `#263050` |
| Primary accent | `#4FB0FF` |
| Warm secondary accent | `#FB923C` |
| Danger / error | `#FF9C8F` |

### 1.4 Temperature scale (the gradient inside forecast range bars)

| Band | Light | Dark |
|---|---|---|
| Cold | `#2E9BE6` | `#56B3F0` |
| Cool | `#22C08A` | `#45D3A0` |
| Warm | `#F5A524` | `#FFC061` |
| Hot | `#F2542D` | `#FF7A52` |

## 2. Typography

**Inter Variable, self-hosted** through `@fontsource-variable/inter`, with a system fallback stack.
It is bundled rather than loaded from the Google Fonts CDN on purpose: WearCast is a PWA, and a CDN
font request fails offline, dropping an installed app back to system fonts.

All numeric readouts use `font-variant-numeric: tabular-nums` so digits keep a constant width and the
layout does not jitter as values change.

Scale tokens (defined in `src/index.css`):

| Token | Size | Used for |
|---|---|---|
| `--text-display` | 4.25rem | The current temperature - the focal point of the screen |
| `--text-2xl` | 1.75rem | City name on the detail page |
| `--text-xl` | 1.375rem | Temperature on a city card |
| `--text-lg` | 1.125rem | City name on a card, section headings |
| `--text-base` | 0.9375rem | Body copy, outfit advice |
| `--text-sm` | 0.8125rem | Secondary data labels (humidity, wind, precipitation) |
| `--text-xs` | 0.75rem | Overline labels, footnotes |

The governing principle: **the temperature always carries the most visual weight on screen.**
Condition text and supporting data are deliberately lighter, so nothing competes with it.

## 3. Screen layouts

### 3.0 Responsive layout system (full page)

**Design principle: content is never locked into a narrow centre column.** WearCast is expected to
keep growing (more cities, more data, an AI chat panel later), so the layout is built as a full-page
app shell that genuinely uses horizontal space on wide screens.

**Breakpoints:**

| Breakpoint | Layout | Notes |
|---|---|---|
| `< 1024px` (phones, portrait tablets) | **Single column** | List and detail are mutually exclusive, preserving the original PWA phone flow with a "Back to cities" link |
| `>= 1024px` (desktop, landscape tablets) | **Two columns**: sidebar + main | The saved-city sidebar is pinned left, the selected city fills the right. Both visible at once, no screen switching |
| `>= 1280px` | Main content splits in two | Left: current conditions, hourly, seven-day forecast. Right: condition tiles and outfit advice |
| `>= 1440px` (only with a chat panel present) | **Three columns**: sidebar + main + panel | Reserved for the AI chat panel (see `ARCHITECTURE.md` section 9); not implemented yet |

**Grid areas:**

```
>=1024px                          >=1440px (once an AI chat panel exists)
┌──────── header ─────────┐       ┌────────── header ──────────┐
│ sidebar │     main      │       │ sidebar │  main  │  chat   │
│ (cities)│ (forecast +   │       │         │        │  (AI)   │
│         │  advice)      │       │         │        │         │
└─────────┴───────────────┘       └─────────┴────────┴─────────┘
```

- `header`: sticky, containing the app title, the °C/°F toggle and the theme toggle.
- `sidebar`: sticky and independently scrollable, so the list stays put while the main area scrolls.
- The selected city card is outlined in the accent colour and carries `aria-current="page"`.
- With no city selected on a wide screen (the `/` route), the main area shows a guiding empty state
  rather than blank space.

**How the third column arrives (important):** it is not a pre-cut empty column - that would leave an
obvious hole before there is anything to put in it. The CSS uses `.app__body:has(.app__chat)`, so
adding `<aside className="app__chat">` inside `.app__body` switches wide screens from two columns to
three automatically, **with no layout rewrite**.

**Mobile must not regress:** any wide-screen layout change must be verified against the `< 1024px`
single-column flow. WearCast is a PWA and the phone remains the primary context.

### 3.1 Saved cities (the left sidebar on wide screens)

- A scrollable list of cards, one per saved city:
  - City name and country, in English.
  - Current temperature at a large size, with the weather icon.
  - The card background uses the gradient for that city's current conditions (section 1.1).
- Cards can be reordered by **pressing and holding the card itself** - there is no drag handle. A
  short tap opens the detail view instead.
  - Picking a card up scales it slightly, tilts it and raises its shadow, so it visibly leaves the
    plane of the list. The other cards animate out of the way, and the card settles back into its
    slot on release.
  - Touch uses a long press to start a drag. `touch-action` deliberately stays at its default so a
    finger can still scroll the list; moving before the long press completes is treated as a scroll.
  - `Alt` + `↑`/`↓` is the keyboard equivalent. `Alt` is required so plain arrow keys keep their
    normal focus behaviour.
- Above the list: a search field for adding a city (debounced, live results) and "Use my current
  location".

### 3.2 City detail (the main content area on wide screens)

- Hero: city name, current temperature, condition text, feels-like temperature, over the current
  condition gradient.
- Hourly strip for the next 24 hours, horizontally scrollable.
- **Seven-day forecast, one row per day**: weekday and date, weather icon, precipitation
  probability, and a temperature range bar. The bar's track represents the whole week's minimum to
  maximum, and the coloured segment is that day's range, so days can be compared at a glance -
  something bare "31° / 25°" numbers cannot convey.
- Condition tiles: feels-like, humidity, wind, pressure, sunrise and sunset.
- The outfit advice card (section 3.3).
- Arrangement varies by breakpoint (section 3.0):
  - `< 1280px`: stacked top to bottom.
  - `>= 1280px`: left column holds the hero, hourly strip and seven-day forecast; right column holds
    the condition tiles and outfit advice, so the page does not become one long scroll.
- The "Back to cities" link only appears below 1024px. On wide screens the sidebar is always present,
  so a back button would be meaningless.

### 3.3 Outfit advice card

- Its own card, visually separated from the weather data by surface colour and shadow.
- Content: a list of "icon + text" items, for example:
  - Jacket icon + "Warm by day, cool after dark - bring a light jacket for the evening"
  - Umbrella icon + "80% chance of rain - take an umbrella"
  - Sunscreen icon + "High UV - wear sunscreen and sunglasses"
- The card uses a neutral surface (light `#FFFFFF`, dark `#141B2F`) with accent-coloured icons, so it
  never competes with the weather gradients.

### 3.4 Day drill-down and the hourly chart

Tapping a row in the seven-day forecast opens that day at `/city/<id>/day/<date>`. The whole row is
the target rather than a small chevron: it is a large hit area on touch, and it keeps the row
readable as one object instead of content plus a control.

The day view shows the temperature curve for that day as **inline SVG**, hand-written rather than
charted by a library. The data is one series plus a row of precipitation bars, and every colour has
to come from the design tokens to work in both themes - a charting library would add roughly a
hundred kilobytes to a PWA bundle and then need overriding to match those tokens anyway.

- The `viewBox` is fixed at 720x240 and the element scales with CSS, so the chart is responsive with
  no measurement, no resize listener and no layout effect. Text stays undistorted because the aspect
  ratio is preserved.
- The curve is a cubic path whose control points sit at the horizontal midpoint of each segment.
  That prevents overshoot past a local minimum or maximum, which matters because an overshoot would
  draw a temperature the forecast never predicted.
- Temperature and time are labelled every third point, so 24 hours does not become 24 overlapping
  labels.
- Precipitation bars are drawn only where a probability exists and is above zero. An undefined
  probability is not zero, and a zero-height bar would assert a forecast the provider never made.
- The precipitation legend sits in the card heading rather than inside the SVG, where it collided
  with the hour labels.

## 4. Icons

Two icon sets, both open source, chosen so nothing has to be drawn by hand (per the KISS section of
`RULES.md`):

- **Weather conditions**: Meteocons via `@bybas/weather-icons`. These are purpose-built weather
  icons, rendered as SVG.
- **UI affordances** (search, close, location, back, theme, humidity, wind, pressure, sunrise,
  sunset, and the outfit advice icons): `lucide-react`, a consistent outline set.

Emoji are deliberately not used. Beyond looking inconsistent with a designed interface, emoji render
completely differently on Windows, macOS and Android, which makes them a cross-platform correctness
problem rather than only an aesthetic one.

Condition-to-icon mapping is centralised in `src/presentation/components/WeatherIcon.tsx`, so the
Domain layer never knows an icon exists.

## 5. Light and dark mode

- The default follows the system setting (`prefers-color-scheme`), with a manual toggle in the
  header. The choice is persisted in localStorage.
- `useTheme` writes the *resolved* theme to `data-theme` on the root element, so CSS only ever has to
  handle `light` or `dark`. The `prefers-color-scheme` block in `index.css` exists purely to style
  the first paint before JavaScript runs; its values are copied from the `[data-theme='dark']` block
  and the two must be kept in sync.
- Switching changes the neutral tokens (sections 1.2 and 1.3). In dark mode every city card uses the
  night gradient rather than its condition gradient, so the sidebar reads as one calm surface instead
  of a patchwork of bright colours at night.
- Weather icons must retain enough contrast on dark surfaces.

## 6. Accessibility (colour contrast)

- Body text must meet WCAG AA (4.5:1) against its background. Verified by `npm run contrast`, which
  fails the build script if any pair falls short:
  - Light: primary text `#0F172A` on the card surface `#FFFFFF` - 17.85:1.
  - Dark: primary text `#E8EEF9` on the card surface `#141B2F` - 14.69:1.
  - White on the lightest end of every weather gradient - the tightest is clear-day `#0077C8` at
    4.70:1, which is why that value cannot be brightened further.
- Never convey information by colour alone. A heat warning pairs the colour with text and an icon,
  never a coloured block on its own.
- White text over a weather gradient additionally sits above a bottom-up dark scrim, so contrast
  holds even where a photo-like gradient lightens.
