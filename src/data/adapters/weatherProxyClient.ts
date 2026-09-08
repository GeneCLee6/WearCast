import type { WeatherProvider } from '../../config/env';

/**
 * 前端呼叫自家 /api/weather 反向代理的共用工具（Data 層）。
 * Shared fetch helper for the app's own /api/weather proxy.
 *
 * 為什麼所有 Adapter 都要走這裡（安全性）：
 * 第三方 API Key 只存在於伺服器端環境變數（WEATHER_API_KEY，無 VITE_ 前綴），前端完全拿不到，
 * 也不會被打包進 JS bundle。前端只知道「呼叫自家的 /api/weather」，金鑰由 api/weather.ts 補上。
 *
 * 集中在此檔案的原因（DRY）：路徑、錯誤訊息轉換、未設定金鑰的判斷只寫一次，
 * OpenWeatherMapAdapter / 城市搜尋 / 未來的其他 Adapter 都共用。
 */

const WEATHER_PROXY_PATH = '/api/weather';

/** 伺服器尚未設定金鑰時，代理會回 503 + 這個 code；轉成使用者看得懂的錯誤訊息 */
export const NOT_CONFIGURED_CODE = 'not_configured';

interface ProxyErrorBody {
  code?: string;
  message?: string;
}

export interface WeatherProxyQuery {
  op: 'current' | 'forecast' | 'geocode' | 'reverse';
  provider: WeatherProvider;
  latitude?: number;
  longitude?: number;
  query?: string;
  limit?: number;
  days?: number;
}

function buildProxyUrl(query: WeatherProxyQuery): string {
  const params = new URLSearchParams({ op: query.op, provider: query.provider });
  if (query.latitude !== undefined) params.set('lat', String(query.latitude));
  if (query.longitude !== undefined) params.set('lon', String(query.longitude));
  if (query.query !== undefined) params.set('q', query.query);
  if (query.limit !== undefined) params.set('limit', String(query.limit));
  if (query.days !== undefined) params.set('days', String(query.days));
  return `${WEATHER_PROXY_PATH}?${params.toString()}`;
}

/**
 * 呼叫代理並回傳解析後的 JSON。
 * 任何失敗都以 Error 拋出（含使用者看得懂的中文訊息），由 GetForecastForCity 決定如何降級
 * （見 ARCHITECTURE.md 第 6 節）；Adapter 本身不做快取或降級。
 */
export async function fetchViaWeatherProxy<T>(query: WeatherProxyQuery): Promise<T> {
  let response: Response;
  try {
    response = await fetch(buildProxyUrl(query));
  } catch {
    throw new Error('無法連線到天氣服務，請確認網路狀態後重試');
  }

  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as ProxyErrorBody;
    throw new Error(body.message ?? `天氣服務請求失敗（狀態碼 ${response.status}）`);
  }

  return (await response.json()) as T;
}

export interface WeatherProxyStatus {
  /** 至少有一個供應商的金鑰已設定 */
  configured: boolean;
  /** 各供應商是否已設定金鑰，例如 { openweathermap: true, weatherapi: false } */
  providers: Record<string, boolean>;
}

/**
 * 查詢伺服器端是否已設定金鑰。
 * 回傳的內容只有布林值，不包含任何金鑰內容，因此可以安全地讓前端讀取。
 */
export async function fetchWeatherProxyStatus(): Promise<WeatherProxyStatus> {
  const response = await fetch(`${WEATHER_PROXY_PATH}?op=status`);
  if (!response.ok) {
    throw new Error(`無法確認天氣服務狀態（狀態碼 ${response.status}）`);
  }
  return (await response.json()) as WeatherProxyStatus;
}
