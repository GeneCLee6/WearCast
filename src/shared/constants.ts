import { createCity } from '../domain/entities/City';
import type { City } from '../domain/entities/City';

/**
 * 預設常用城市清單（新竹、墨爾本）。
 * 只在此定義一次，ManageFavoriteCities 初始化邏輯與任何「重設為預設值」的功能都必須引用此常數（DRY，見 RULES.md 第 2 節）。
 *
 * 經緯度來源：
 * - 新竹市（Hsinchu, Taiwan）：24.8138° N, 120.9675° E
 * - 墨爾本（Melbourne, Australia）：-37.8136° S, 144.9631° E
 */
export const DEFAULT_FAVORITE_CITIES: City[] = [
  createCity({
    nameZh: '新竹',
    nameEn: 'Hsinchu',
    countryZh: '台灣',
    countryEn: 'Taiwan',
    latitude: 24.8138,
    longitude: 120.9675,
    sortOrder: 0,
  }),
  createCity({
    nameZh: '墨爾本',
    nameEn: 'Melbourne',
    countryZh: '澳洲',
    countryEn: 'Australia',
    latitude: -37.8136,
    longitude: 144.9631,
    sortOrder: 1,
  }),
];

/** 天氣快取有效期（毫秒），建議 15–30 分鐘（見 ARCHITECTURE.md 第 6 節），此處取中間值 20 分鐘 */
export const WEATHER_CACHE_TTL_MS = 20 * 60 * 1000;

/** 多日預報要抓取的天數（見 PRD.md 3.2） */
export const FORECAST_DAYS = 7;

/** localStorage 的 key，集中管理避免各處各自硬編碼字串（DRY） */
export const STORAGE_KEYS = {
  favoriteCities: 'wearcast:favoriteCities',
  weatherCachePrefix: 'wearcast:weatherCache:',
  themePreference: 'wearcast:themePreference',
  temperatureUnit: 'wearcast:temperatureUnit',
} as const;
