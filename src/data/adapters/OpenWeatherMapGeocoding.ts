import { createCity, type City } from '../../domain/entities/City';

/**
 * 城市名稱搜尋（新增城市時使用，見 PRD.md 3.1「透過城市名稱搜尋，取得經緯度」）。
 * 沿用 OpenWeatherMap 的 Geocoding API（與天氣查詢共用同一組 API Key，避免使用者要再申請一次帳號，符合 KISS）。
 * 這不是 WeatherApiClient 介面的一部分（ISP：天氣查詢與地理編碼是不同用途），因此獨立成自己的函式，
 * 不強迫 WeatherApiClient 的實作者一併實作城市搜尋。
 */
const GEOCODING_URL = 'https://api.openweathermap.org/geo/1.0/direct';

interface OwmGeocodingResult {
  name: string;
  local_names?: Record<string, string>;
  lat: number;
  lon: number;
  country: string;
  state?: string;
}

export async function searchCities(query: string, apiKey: string, limit = 5): Promise<City[]> {
  if (!query.trim()) return [];
  const url = `${GEOCODING_URL}?q=${encodeURIComponent(query)}&limit=${limit}&appid=${apiKey}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`城市搜尋失敗（狀態碼 ${response.status}）`);
  }
  const results = (await response.json()) as OwmGeocodingResult[];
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
