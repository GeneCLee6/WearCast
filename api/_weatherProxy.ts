/**
 * 天氣 API 反向代理的核心邏輯（與執行環境無關的純函式）。
 * Framework-neutral core of the weather proxy: same code serves Vercel functions and the Vite dev server.
 *
 * 為什麼需要這一層（安全性，非常重要）：
 * Vite 的 `VITE_` 前綴環境變數會被「編譯進前端 JS bundle」，任何人打開 DevTools 都能讀到。
 * 因此 API Key 一旦用 `VITE_WEATHER_API_KEY` 管理，部署上線後就等同公開。
 * 本模組讓瀏覽器只呼叫自家的 /api/weather，由伺服器端用「沒有 VITE_ 前綴」的環境變數
 * （WEATHER_API_KEY 等）去打第三方 API，金鑰永遠不離開伺服器。
 *
 * 檔名以底線開頭：Vercel 不會把 `api/_*.ts` 當成對外端點，只當成被 import 的模組。
 */

/** 伺服器端環境變數（絕對不可加 VITE_ 前綴，否則會被打包進前端） */
export interface WeatherProxyEnv {
  /** OpenWeatherMap 的 API Key */
  WEATHER_API_KEY?: string;
  /** WeatherAPI.com 的 API Key（第二個供應商，見 ARCHITECTURE.md OCP 段落） */
  WEATHERAPI_COM_KEY?: string;
  [key: string]: string | undefined;
}

export interface ProxyResult {
  status: number;
  body: unknown;
  /** 建議的 Cache-Control 標頭，讓 CDN 也能吸收一部分重複查詢，保護免費方案額度 */
  cacheControl?: string;
}

/** 支援的操作。每個供應商都必須能回答這四種查詢，否則不得列入 PROVIDERS。 */
export type ProxyOperation = 'current' | 'forecast' | 'geocode' | 'reverse';

export interface ProxyRequestParams {
  latitude: number;
  longitude: number;
  /** geocode 專用：搜尋字串 */
  query: string;
  /** geocode 專用：最多幾筆結果 */
  limit: number;
  /** forecast 專用：要幾天 */
  days: number;
}

interface ProviderDefinition {
  /** 對應的伺服器端環境變數名稱 */
  envKey: keyof WeatherProxyEnv & string;
  /** 只允許代理到這個 host，避免被當成任意轉發的 SSRF 跳板 */
  allowedHost: string;
  buildUrl(operation: ProxyOperation, params: ProxyRequestParams, apiKey: string): string;
}

/**
 * 供應商註冊表。新增供應商＝在此新增一項，不需要修改 handleWeatherProxy 的流程（OCP，見 RULES.md 1.2）。
 */
export const PROVIDERS: Record<string, ProviderDefinition> = {
  openweathermap: {
    envKey: 'WEATHER_API_KEY',
    allowedHost: 'api.openweathermap.org',
    buildUrl(operation, params, apiKey) {
      const base = 'https://api.openweathermap.org';
      switch (operation) {
        case 'current':
          return `${base}/data/2.5/weather?lat=${params.latitude}&lon=${params.longitude}&units=metric&appid=${apiKey}`;
        case 'forecast':
          return `${base}/data/2.5/forecast?lat=${params.latitude}&lon=${params.longitude}&units=metric&appid=${apiKey}`;
        case 'geocode':
          return `${base}/geo/1.0/direct?q=${encodeURIComponent(params.query)}&limit=${params.limit}&appid=${apiKey}`;
        case 'reverse':
          return `${base}/geo/1.0/reverse?lat=${params.latitude}&lon=${params.longitude}&limit=${params.limit}&appid=${apiKey}`;
      }
    },
  },
  weatherapi: {
    envKey: 'WEATHERAPI_COM_KEY',
    allowedHost: 'api.weatherapi.com',
    buildUrl(operation, params, apiKey) {
      const base = 'https://api.weatherapi.com/v1';
      const coords = `${params.latitude},${params.longitude}`;
      switch (operation) {
        case 'current':
          return `${base}/current.json?key=${apiKey}&q=${encodeURIComponent(coords)}&aqi=no`;
        case 'forecast':
          return `${base}/forecast.json?key=${apiKey}&q=${encodeURIComponent(coords)}&days=${params.days}&aqi=no&alerts=no`;
        case 'geocode':
          return `${base}/search.json?key=${apiKey}&q=${encodeURIComponent(params.query)}`;
        case 'reverse':
          return `${base}/search.json?key=${apiKey}&q=${encodeURIComponent(coords)}`;
      }
    },
  },
};

export const NOT_CONFIGURED_MESSAGE =
  '伺服器尚未設定天氣 API Key，請在 Vercel 專案的環境變數（或本機 .env）中設定後再試';

function isConfigured(env: WeatherProxyEnv, providerId: string): boolean {
  const provider = PROVIDERS[providerId];
  if (!provider) return false;
  return (env[provider.envKey] ?? '').trim().length > 0;
}

/** /api/weather?op=status 的回應：讓前端知道「要不要顯示設定引導畫面」，但完全不洩漏金鑰內容 */
export function buildStatusResult(env: WeatherProxyEnv): ProxyResult {
  const providers: Record<string, boolean> = {};
  for (const providerId of Object.keys(PROVIDERS)) {
    providers[providerId] = isConfigured(env, providerId);
  }
  return {
    status: 200,
    body: { providers, configured: Object.values(providers).some(Boolean) },
    cacheControl: 'no-store',
  };
}

function parseNumber(raw: string | null): number | null {
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

type FetchLike = (input: string) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/**
 * 處理一次代理請求。
 *
 * @param requestUrl 完整或相對的請求 URL（只會讀取其 query string）
 * @param env 伺服器端環境變數
 * @param fetchImpl 可注入的 fetch（測試用，DIP）
 */
export async function handleWeatherProxy(
  requestUrl: string,
  env: WeatherProxyEnv,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<ProxyResult> {
  const url = new URL(requestUrl, 'http://localhost');
  const search = url.searchParams;

  const providerId = search.get('provider') ?? 'openweathermap';
  const operation = search.get('op') ?? '';

  if (operation === 'status') {
    return buildStatusResult(env);
  }

  const provider = PROVIDERS[providerId];
  if (!provider) {
    return { status: 400, body: { code: 'unknown_provider', message: `不支援的天氣供應商：${providerId}` } };
  }

  const apiKey = (env[provider.envKey] ?? '').trim();
  if (!apiKey) {
    return { status: 503, body: { code: 'not_configured', message: NOT_CONFIGURED_MESSAGE }, cacheControl: 'no-store' };
  }

  if (operation !== 'current' && operation !== 'forecast' && operation !== 'geocode' && operation !== 'reverse') {
    return { status: 400, body: { code: 'unknown_operation', message: `不支援的操作：${operation || '(空白)'}` } };
  }

  // ---- 參數驗證：只放行合法輸入，避免把任意字串接到上游 URL 上 ----
  const query = (search.get('q') ?? '').slice(0, 100);
  if (operation === 'geocode' && query.trim() === '') {
    return { status: 400, body: { code: 'invalid_query', message: '請提供要搜尋的城市名稱' } };
  }

  const latitude = parseNumber(search.get('lat'));
  const longitude = parseNumber(search.get('lon'));
  if (operation !== 'geocode') {
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return { status: 400, body: { code: 'invalid_coordinates', message: '經緯度參數不正確' } };
    }
  }

  const params: ProxyRequestParams = {
    latitude: latitude ?? 0,
    longitude: longitude ?? 0,
    query,
    limit: clamp(parseNumber(search.get('limit')) ?? 5, 1, 10),
    days: clamp(parseNumber(search.get('days')) ?? 7, 1, 10),
  };

  const upstreamUrl = provider.buildUrl(operation, params, apiKey);
  if (new URL(upstreamUrl).host !== provider.allowedHost) {
    // 理論上不會發生，但保留這道防線避免日後改動不小心讓代理變成任意轉發
    return { status: 500, body: { code: 'invalid_upstream', message: '代理目標不在允許清單中' } };
  }

  try {
    const response = await fetchImpl(upstreamUrl);
    if (!response.ok) {
      if (response.status === 429) {
        return { status: 429, body: { code: 'rate_limited', message: '已達天氣 API 查詢上限，請稍後再試' } };
      }
      if (response.status === 401 || response.status === 403) {
        // 不把上游的原始錯誤內容回傳，避免任何金鑰相關資訊外流
        return { status: 502, body: { code: 'upstream_auth_failed', message: '天氣 API 金鑰無效或尚未啟用' } };
      }
      return {
        status: 502,
        body: { code: 'upstream_error', message: `天氣 API 請求失敗（狀態碼 ${response.status}）` },
      };
    }

    return {
      status: 200,
      body: await response.json(),
      // 與前端 20 分鐘快取同量級，讓 CDN 也吸收一部分重複查詢
      cacheControl: 'public, max-age=0, s-maxage=600, stale-while-revalidate=1200',
    };
  } catch {
    return { status: 502, body: { code: 'upstream_unreachable', message: '無法連線到天氣 API，請稍後再試' } };
  }
}
