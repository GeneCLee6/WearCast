import type { OutfitAdviceItem } from '../domain/entities/OutfitSuggestion';
import type { WeatherCondition } from '../domain/entities/WeatherForecast';
import type { Locale } from '../shared/locale';

/**
 * Every user-facing string in the app lives here, once per UI language.
 *
 * The first visit follows the browser language (Chinese gets Traditional Chinese, everything else
 * English), and the other language is one tap away in the header (see hooks/useLocale.ts). Components read the active dictionary through `useStrings()`, never a
 * hardcoded string.
 *
 * Why there is still no i18n framework (KISS, RULES.md 3): two languages and one flat module do not
 * need i18next's configuration or dependency. The typing does the work a framework would: the
 * Chinese dictionary is declared as `Strings`, the type of the English one, so a key missing from
 * either side is a compile error, and tests/presentation/strings.test.ts checks the key sets match
 * at runtime as well. Entries that take parameters are functions, so interpolation and word order
 * stay per-language.
 *
 * Copy produced outside Presentation - outfit advice (Domain) and the vendor's condition text
 * (Data) - stays English at the source. The `translate` entries below map it by its stable keys
 * (`reasonCode`, `WeatherCondition`), so neither layer learns about languages.
 */

const en = {
  app: {
    title: 'WearCast',
    tagline: 'Weather, translated into what to wear',
    documentTitle: 'WearCast - Weather, translated into what to wear',
    themeToggleLabel: 'Toggle colour theme',
    themeStatus: (mode: 'system' | 'light' | 'dark'): string =>
      mode === 'system' ? 'Following system' : mode === 'dark' ? 'Dark' : 'Light',
    unitToggleLabel: (unit: 'C' | 'F') => `Switch temperature unit, currently ${unit === 'C' ? 'Celsius' : 'Fahrenheit'}`,
    /** The visible text of the language switch: the language it switches *to*, in that language */
    languageToggle: '中文',
    languageToggleLabel: 'Switch to Traditional Chinese (切換為繁體中文)',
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
    /** The WHO qualitative band for a UV index, which reads better beside the raw number */
    uvBand: (uvIndex: number): string =>
      uvIndex < 3 ? 'Low' : uvIndex < 6 ? 'Moderate' : uvIndex < 8 ? 'High' : uvIndex < 11 ? 'Very high' : 'Extreme',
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
    error: 'The assistant could not answer that.',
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

  translate: {
    /** Outfit advice is written in English by the Domain, so English shows it as-is */
    advice: (item: OutfitAdviceItem): string => item.text,
    /** The vendor's condition text is English already */
    conditionText: (text: string, _condition: WeatherCondition): string => text,
    /**
     * An error message from the Data layer or the server (always English), or the given fallback
     * when there is none. Other languages show the fallback rather than leak English.
     */
    errorDetail: (message: string | null | undefined, fallback: string): string => message ?? fallback,
    /** Readable condition names, used as the weather icons' alternative text (accessibility) */
    conditionLabel: {
      'clear-day': 'Clear',
      'clear-night': 'Clear night',
      'partly-cloudy': 'Partly cloudy',
      cloudy: 'Cloudy',
      'light-rain': 'Light rain',
      'heavy-rain': 'Heavy rain',
      thunderstorm: 'Thunderstorm',
      snow: 'Snow',
      fog: 'Fog',
      windy: 'Windy',
      unknown: 'Unknown conditions',
    } as Record<WeatherCondition, string>,
  },
};

export type Strings = typeof en;

/** Traditional Chinese outfit advice, keyed by the Domain rule's stable reasonCode */
const ZH_ADVICE: Record<string, (value?: number) => string> = {
  'very-cold': () => '低於 10°C，穿厚外套保暖',
  'cold-and-windy': () => '又冷又有風，加條圍巾、選件防風外套',
  'mild-and-rainy': () => '涼爽又可能下雨，一件薄外套就夠',
  'high-rain-probability': (value) => (value === undefined ? '降雨機率高，記得帶傘' : `降雨機率 ${value}%，記得帶傘`),
  hot: () => '天氣炎熱，穿短袖和透氣的衣料',
  'high-uv': () => '紫外線強，擦防曬、戴太陽眼鏡',
  'hot-hydration': () => '大熱天，記得多喝水',
  cool: () => '有點涼，穿長袖；在外面待久的話加件薄外套',
  warm: () => '偏暖，穿可以隨時脫下的薄層衣物',
  comfortable: () => '溫和、乾爽又無風，平常的穿著就好，不用外套',
  'high-day-night-diff': () => '早晚溫差大，用洋蔥式穿法方便增減',
  'high-humidity-hot': () => '又熱又濕，選透氣、吸濕排汗的衣料',
  'damp-cold': () => '濕冷，穿防水外層，避免棉質內層',
  'dry-air': () => '空氣乾燥，記得保濕、帶護唇膏',
  'warm-day-cool-night': () => '白天暖、入夜轉涼，晚上帶件薄外套',
  'extreme-day-night-diff': (value) =>
    value === undefined ? '今天溫差很大，晚歸記得帶圍巾或針織衫' : `今天溫差 ${value}°C，晚歸記得帶圍巾或針織衫`,
  'moderate-uv': () => '紫外線中等，在戶外久待就戴帽子或太陽眼鏡',
  'extreme-uv': () => '紫外線極強，避開正午陽光，穿輕薄長袖遮蔽',
  fallback: () => '今天沒什麼特別，照平常穿就好',
};

/**
 * Traditional Chinese for the vendor condition texts WearCast can receive. Open-Meteo, the default
 * provider, only ever sends the WMO descriptions below; anything else (another provider's free
 * text) falls back to the coarse condition name, so the Chinese UI never shows English.
 */
const ZH_CONDITION_TEXT: Record<string, string> = {
  'Clear sky': '晴朗',
  'Mainly clear': '大致晴朗',
  'Partly cloudy': '局部多雲',
  Overcast: '陰天',
  Fog: '霧',
  'Depositing rime fog': '霧淞',
  'Light drizzle': '小毛毛雨',
  Drizzle: '毛毛雨',
  'Dense drizzle': '濃毛毛雨',
  'Light freezing drizzle': '輕微凍毛毛雨',
  'Freezing drizzle': '凍毛毛雨',
  'Slight rain': '小雨',
  'Moderate rain': '中雨',
  'Heavy rain': '大雨',
  'Light freezing rain': '輕微凍雨',
  'Freezing rain': '凍雨',
  'Slight snowfall': '小雪',
  Snowfall: '降雪',
  'Heavy snowfall': '大雪',
  'Snow grains': '米雪',
  'Slight rain showers': '短暫小陣雨',
  'Rain showers': '陣雨',
  'Violent rain showers': '強烈陣雨',
  'Slight snow showers': '短暫小陣雪',
  'Snow showers': '陣雪',
  Thunderstorm: '雷雨',
  'Thunderstorm with hail': '雷雨夾冰雹',
  'Thunderstorm with heavy hail': '雷雨夾大冰雹',
};

const ZH_CONDITION_LABEL: Record<WeatherCondition, string> = {
  'clear-day': '晴',
  'clear-night': '晴朗夜晚',
  'partly-cloudy': '局部多雲',
  cloudy: '多雲',
  'light-rain': '小雨',
  'heavy-rain': '大雨',
  thunderstorm: '雷雨',
  snow: '下雪',
  fog: '霧',
  windy: '強風',
  unknown: '天氣不明',
};

const zhTW: Strings = {
  app: {
    title: 'WearCast',
    tagline: '把天氣翻譯成今天該穿什麼',
    documentTitle: 'WearCast - 把天氣翻譯成今天該穿什麼',
    themeToggleLabel: '切換深淺色主題',
    themeStatus: (mode) => (mode === 'system' ? '跟隨系統' : mode === 'dark' ? '深色' : '淺色'),
    unitToggleLabel: (unit) => `切換溫度單位，目前為${unit === 'C' ? '攝氏' : '華氏'}`,
    languageToggle: 'EN',
    languageToggleLabel: 'Switch to English（切換為英文）',
  },

  banner: {
    notConfigured:
      '尚未設定天氣 API 金鑰。本機請在 .env 設定 WEATHER_API_KEY（注意不要加 VITE_ 前綴，金鑰只留在伺服器端），或加到 Vercel 專案的環境變數。詳見 README.md。',
    unreachable:
      '找不到天氣服務 /api/weather。請用 npm run dev 或 vercel dev 啟動，單純的靜態檔案伺服器無法提供這個端點。',
  },

  cityList: {
    sectionLabel: '已存城市',
    dragHint: '點城市看詳情；長按可拖曳調整順序。',
    reorderHint: (city) => `長按可調整 ${city} 的順序，或按住 Alt 再按上下方向鍵`,
    viewCityLabel: (city) => `查看 ${city} 的完整預報`,
    removeCityLabel: (city) => `移除 ${city}`,
    footerNote: '預報會快取 20 分鐘，以免超出免費 API 額度。',
    savedCount: (count, max) => `已存 ${count}/${max}`,
    limitReached: (max) => `最多可存 ${max} 個城市，請先移除一個再新增。`,
    overLimit: (count, max) =>
      `最多可存 ${max} 個城市，你在上限設立前已存了 ${count} 個。請移除 ${count - max + 1} 個才能再新增。`,
  },

  addCity: {
    searchPlaceholder: '新增城市，例如 Tokyo',
    searchLabel: '搜尋城市',
    search: '搜尋',
    searching: '搜尋中…',
    useMyLocation: '使用目前位置',
    locating: '定位中…',
    noResults: '找不到相符的城市，請檢查拼字後再試一次。',
    add: '新增',
    added: (city) => `已新增 ${city}`,
    clearSearch: '清除搜尋',
    unknownSearchError: '搜尋城市時發生錯誤。',
    unknownLocationError: '取得位置時發生錯誤。',
    reverseLookupFailed: '已取得你的位置，但找不到對應的城市名稱，請改用搜尋新增。',
    addedFromLocation: (city) => `已新增目前位置：${city}`,
  },

  detail: {
    back: '回到城市列表',
    loading: '載入預報中…',
    error: '無法載入預報。',
    retry: '重試',
    stale: '這份資料可能已經過時',
    feelsLike: '體感',
    emptyTitle: '選一個城市',
    emptyHintWide: '從左邊的列表選一個城市，查看完整預報、天氣狀況和穿搭建議。',
    emptyHintNarrow: '從上方的列表選一個城市，查看完整預報、天氣狀況和穿搭建議。',
  },

  today: {
    title: '今天',
    hourly: '未來 24 小時',
    conditions: '天氣狀況',
    feelsLike: '體感溫度',
    humidity: '濕度',
    wind: '風速',
    uvIndex: '紫外線指數',
    sunrise: '日出',
    sunset: '日落',
    pressure: '氣壓',
    precipitation: '降雨機率',
    unavailable: '無資料',
    uvBand: (uvIndex) =>
      uvIndex < 3 ? '低量' : uvIndex < 6 ? '中量' : uvIndex < 8 ? '高量' : uvIndex < 11 ? '過量' : '危險',
  },

  chat: {
    title: '問問天氣',
    open: '詢問助理',
    close: '關閉助理',
    placeholder: '明天該穿什麼？',
    send: '送出',
    thinking: '正在查預報…',
    intro: '用平常說話的方式問就好。回答使用的預報和穿搭規則，跟 app 其他地方完全一樣。',
    examples: ['明天在墨爾本該穿什麼？', '這週哪一天最適合出門？', '今天需要帶傘嗎？'],
    footnote: '助理只會讀取你已存的城市，也不會編造沒查過的天氣。',
    earlier: (count) => `較早的訊息（${count}）`,
    earlierTitle: '較早的訊息',
    fullConversation: '顯示完整對話',
    fullConversationTitle: '對話',
    error: '助理暫時無法回答，請稍後再試。',
  },

  day: {
    back: (city) => `回到 ${city}`,
    chartTitle: '全天溫度變化',
    hourByHour: '逐時預報',
    noHourly: '這個資料來源沒有提供這麼遠的逐時資料。',
    openLabel: (day) => `查看 ${day} 的逐時預報`,
  },

  timeline: {
    tableCaption: '未來 24 小時逐時預報',
    time: '時間',
    condition: '天氣',
    temperature: '溫度',
    rain: '降雨機率',
  },

  chart: {
    label: (low, high, hours) => `${hours} 小時溫度曲線，範圍 ${low} 到 ${high}`,
    precipitationAxis: '降雨機率',
  },

  forecast: {
    title: '7 天預報',
    empty: '沒有多日預報資料。',
    today: '今天',
  },

  outfit: {
    title: '今天穿什麼',
    loading: '正在讀取預報…',
    empty: '還沒有穿搭建議。',
    more: (count) => `還有 ${count} 則`,
    moreLabel: (count) => `顯示全部穿搭建議，還有 ${count} 則`,
  },

  dialog: {
    close: '關閉',
  },

  units: {
    metresPerSecond: 'm/s',
    hectopascal: 'hPa',
  },

  translate: {
    advice: (item) => ZH_ADVICE[item.reasonCode]?.(item.value) ?? item.text,
    conditionText: (text, condition) => ZH_CONDITION_TEXT[text] ?? ZH_CONDITION_LABEL[condition],
    errorDetail: (_message, fallback) => fallback,
    conditionLabel: ZH_CONDITION_LABEL,
  },
};

export const dictionaries: Record<Locale, Strings> = {
  en,
  'zh-TW': zhTW,
};

/**
 * The English dictionary. Components should call `useStrings()` so they follow the chosen
 * language; this export remains for tests and non-React code that only ever needs the default.
 */
export const strings: Strings = en;

/** Reason codes the Chinese dictionary translates, exported for the completeness test */
export const TRANSLATED_ADVICE_CODES: readonly string[] = Object.keys(ZH_ADVICE);

/** Vendor condition texts the Chinese dictionary translates, exported for the completeness test */
export const TRANSLATED_CONDITION_TEXTS: readonly string[] = Object.keys(ZH_CONDITION_TEXT);
