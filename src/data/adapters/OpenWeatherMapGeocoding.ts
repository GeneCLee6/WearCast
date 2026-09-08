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

export async function searchCities(query: string, limit = 5): Promise<City[]> {
  if (!query.trim()) return [];

  const results = await fetchViaWeatherProxy<OwmGeocodingResult[]>({
    op: 'geocode',
    provider: 'openweathermap',
    query,
    limit,
  });

  return results.map((r, index) =>
    createCity({
      nameZh: r.local_names?.zh ?? r.name,
      nameEn: r.name,
      countryZh: r.country,
      countryEn: r.country,
      latitude: r.lat,
      longitude: r.lon,
      sortOrder: index,
    }),
  );
}
