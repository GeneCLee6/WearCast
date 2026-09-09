import { createCity, type City } from '../../domain/entities/City';
import { fetchViaWeatherProxy } from './weatherProxyClient';

/**
 * 城市名稱搜尋（新增城市時使用，見 PRD.md 3.1「透過城市名稱搜尋，取得經緯度」）。
 * 沿用 OpenWeatherMap 的 Geocoding API（與天氣查詢共用同一組 API Key，避免使用者要再申請一次帳號，符合 KISS）。
 * 這不是 WeatherApiClient 介面的一部分（ISP：天氣查詢與地理編碼是不同用途），因此獨立成自己的函式，
 * 不強迫 WeatherApiClient 的實作者一併實作城市搜尋。
 *
 * 與天氣查詢一樣，這裡也只呼叫自家的 /api/weather?op=geocode 代理，API Key 留在伺服器端。
 */

interface OwmGeocodingResult {
  name: string;
  local_names?: Record<string, string>;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

/** 把 Geocoding API 的一筆結果轉成 Domain 的 City（DRY：正查與反查共用同一份轉換） */
function toCity(result: OwmGeocodingResult, sortOrder: number): City {
  return createCity({
    nameZh: result.local_names?.zh ?? result.name,
    nameEn: result.name,
    countryZh: result.country,
    countryEn: result.country,
    latitude: result.lat,
    longitude: result.lon,
    sortOrder,
  });
}

/**
 * 由經緯度反查城市（「使用目前位置」功能會用到，見 PRD.md 3.1）。
 * 查無結果時回傳 null，由呼叫端顯示提示，而不是寫入一個沒有名稱的城市。
 */
export async function reverseGeocode(latitude: number, longitude: number): Promise<City | null> {
  const results = await fetchViaWeatherProxy<OwmGeocodingResult[]>({
    op: 'reverse',
    provider: 'openweathermap',
    latitude,
    longitude,
    limit: 1,
  });

  const first = results[0];
  if (!first) return null;
  // 用裝置實際回報的座標建立城市，避免用行政區中心點取代使用者所在位置
  return toCity({ ...first, lat: latitude, lon: longitude }, 0);
}

export async function searchCities(query: string, limit = 5): Promise<City[]> {
  if (!query.trim()) return [];

  const results = await fetchViaWeatherProxy<OwmGeocodingResult[]>({
    op: 'geocode',
    provider: 'openweathermap',
    query,
    limit,
  });

  return results.map(toCity);
}
