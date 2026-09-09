/**
 * 所有「顯示給使用者的英文文字」集中在這裡。
 * Single source of truth for user-facing copy. UI is English; docs and code comments stay Chinese.
 *
 * 為什麼不裝 i18n 框架（KISS，見 RULES.md 第 3 節）：
 * 目前只有一種語言，裝 i18next 這類框架只是多一層設定與相依套件，沒有帶來任何價值。
 *
 * 但結構上有為未來的多語系留路：所有文字都經過這一個模組（元件不寫死字串），
 * 因此日後要加語言時，只需要把 `strings` 換成「依語言挑選字典」的函式並改一個
 * import，不需要回頭改每一個元件。函式型的項目（帶參數的句子）也已經是函式，
 * 不需要為了插值而改寫呼叫端。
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

  forecast: {
    title: '7-day forecast',
    empty: 'No multi-day forecast available.',
    today: 'Today',
  },

  outfit: {
    title: 'What to wear',
    loading: 'Reading the forecast…',
    empty: 'No outfit advice yet.',
  },

  units: {
    metresPerSecond: 'm/s',
    hectopascal: 'hPa',
  },
} as const;

/** UV 指數的定性描述（WHO 分級），顯示在數值旁邊比裸數字好懂 */
export function describeUvIndex(uvIndex: number): string {
  if (uvIndex < 3) return 'Low';
  if (uvIndex < 6) return 'Moderate';
  if (uvIndex < 8) return 'High';
  if (uvIndex < 11) return 'Very high';
  return 'Extreme';
}
