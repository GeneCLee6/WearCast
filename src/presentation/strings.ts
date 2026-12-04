/**
 * Every user-facing string in the app lives here.
 * Single source of truth for user-facing copy. UI is English; docs and code comments stay Chinese.
 *
 * Why there is no i18n framework (KISS, RULES.md 3):
 * there is one language today, so i18next and friends would add configuration and a dependency
 * without buying anything.
 *
 * The structure still leaves the door open: every string passes through this one module and no
 * component hardcodes copy, so adding a language means replacing `strings` with a locale-aware
 * lookup and changing one import - not revisiting every component. Entries that take parameters are
 * already functions, so interpolation needs no call-site rewrite either.
 */
export const strings = {
  app: {
    title: 'WearCast',
    tagline: 'Weather, translated into what to wear',
    themeToggleLabel: 'Toggle colour theme',
    themeStatus: (mode: 'system' | 'light' | 'dark') =>
      mode === 'system' ? 'Following system' : mode === 'dark' ? 'Dark' : 'Light',
    unitToggleLabel: (unit: 'C' | 'F') => `Switch temperature unit, currently ${unit === 'C' ? 'Celsius' : 'Fahrenheit'}`,
  },

  banner: {
    notConfigured:
      'No weather API key configured. Set WEATHER_API_KEY in .env locally (note: no VITE_ prefix — the key stays server-side), or add it to your Vercel project environment variables. See README.md.',
    unreachable:
      'Weather service /api/weather not found. Start the app with npm run dev or vercel dev — a plain static file server cannot serve this endpoint.',
  },

  cityList: {
    sectionLabel: 'Saved cities',
    dragHint: 'Tap a city for details. Press and hold to drag it into a new order.',
    reorderHint: (city: string) => `Press and hold to reorder ${city}, or hold Alt and press the up and down arrow keys`,
    viewCityLabel: (city: string) => `View the full forecast for ${city}`,
    removeCityLabel: (city: string) => `Remove ${city}`,
    footerNote: 'Forecasts are cached for 20 minutes to stay within the free API tier.',
    savedCount: (count: number, max: number) => `${count}/${max} saved`,
    limitReached: (max: number) => `You can save up to ${max} cities. Remove one to add another.`,
    overLimit: (count: number, max: number) =>
      `You can save up to ${max} cities and have ${count} from before the limit existed. Remove ${count - max + 1} to add another.`,
  },

  addCity: {
    searchPlaceholder: 'Add a city, e.g. Tokyo',
    searchLabel: 'Search for a city',
    search: 'Search',
    searching: 'Searching…',
    useMyLocation: 'Use my current location',
    locating: 'Locating…',
    noResults: 'No matching city found. Check the spelling and try again.',
    add: 'Add',
    added: (city: string) => `Added ${city}`,
    clearSearch: 'Clear search',
    unknownSearchError: 'Something went wrong while searching for that city.',
    unknownLocationError: 'Something went wrong while getting your location.',
    reverseLookupFailed: 'Found your location, but no matching city name. Try adding it by search instead.',
    addedFromLocation: (city: string) => `Added your current location: ${city}`,
  },

  detail: {
    back: 'Back to cities',
    loading: 'Loading forecast…',
    error: 'Could not load the forecast.',
    retry: 'Retry',
    stale: 'This data may be out of date',
    feelsLike: 'Feels like',
    emptyTitle: 'Pick a city',
    emptyHintWide: 'Choose a city from the list on the left to see its full forecast, conditions and outfit advice.',
    emptyHintNarrow: 'Choose a city from the list above to see its full forecast, conditions and outfit advice.',
  },

  today: {
    title: 'Today',
    hourly: 'Next 24 hours',
    conditions: 'Conditions',
    feelsLike: 'Feels like',
    humidity: 'Humidity',
    wind: 'Wind',
    uvIndex: 'UV index',
    sunrise: 'Sunrise',
    sunset: 'Sunset',
    pressure: 'Pressure',
    precipitation: 'Chance of rain',
    unavailable: 'Not available',
  },

  chat: {
    title: 'Ask about the weather',
    open: 'Ask the assistant',
    close: 'Close the assistant',
    placeholder: 'What should I wear tomorrow?',
    send: 'Send',
    thinking: 'Checking the forecast…',
    intro: 'Ask in plain language. Answers come from the same forecast and the same outfit rules the rest of the app uses.',
    examples: [
      'What should I wear in Melbourne tomorrow?',
      'Which day this week is best for being outdoors?',
      'Do I need an umbrella today?',
    ],
    footnote: 'The assistant reads your saved cities only, and never invents weather it has not looked up.',
    earlier: (count: number) => `Earlier messages (${count})`,
    earlierTitle: 'Earlier messages',
    fullConversation: 'Show the full conversation',
    fullConversationTitle: 'Conversation',
  },

  day: {
    back: (city: string) => `Back to ${city}`,
    chartTitle: 'Temperature through the day',
    hourByHour: 'Hour by hour',
    noHourly: 'This provider does not supply hourly data this far ahead.',
    openLabel: (day: string) => `See ${day} hour by hour`,
  },

  timeline: {
    tableCaption: 'Hourly forecast for the next 24 hours',
    time: 'Time',
    condition: 'Conditions',
    temperature: 'Temperature',
    rain: 'Chance of rain',
  },

  chart: {
    label: (low: string, high: string, hours: number) =>
      `Temperature curve for ${hours} hours, ranging from ${low} to ${high}`,
    precipitationAxis: 'Chance of rain',
  },

  forecast: {
    title: '7-day forecast',
    empty: 'No multi-day forecast available.',
    today: 'Today',
  },

  outfit: {
    title: 'What to wear',
    loading: 'Reading the forecast…',
    empty: 'No outfit advice yet.',
    more: (count: number) => `+${count} more`,
    moreLabel: (count: number) => `Show all outfit advice, ${count} more`,
  },

  dialog: {
    close: 'Close',
  },

  units: {
    metresPerSecond: 'm/s',
    hectopascal: 'hPa',
  },
} as const;

/** The WHO qualitative band for a UV index, which reads better beside the raw number */
export function describeUvIndex(uvIndex: number): string {
  if (uvIndex < 3) return 'Low';
  if (uvIndex < 6) return 'Moderate';
  if (uvIndex < 8) return 'High';
  if (uvIndex < 11) return 'Very high';
  return 'Extreme';
}
