import { handleWeatherProxy, type WeatherProxyEnv } from './_weatherProxy';

/**
 * /api/weather — Vercel Serverless Function：天氣 API 反向代理的入口。
 *
 * 唯一職責是「把 HTTP 請求/回應接到 handleWeatherProxy 上」（SRP）；所有商業邏輯都在 _weatherProxy.ts，
 * 因此本機的 Vite dev server 也能重複使用同一份邏輯（見 vite.config.ts 的 wearcastWeatherApiPlugin）。
 *
 * 支援的查詢：
 *   /api/weather?op=status                                  → 伺服器是否已設定金鑰
 *   /api/weather?op=current&lat=..&lon=..                   → 當前天氣
 *   /api/weather?op=forecast&lat=..&lon=..&days=..          → 多日預報
 *   /api/weather?op=geocode&q=..&limit=..                   → 城市名稱搜尋
 * 皆可加上 &provider=openweathermap|weatherapi 指定供應商（預設 openweathermap）。
 *
 * 金鑰只從伺服器端環境變數讀取（WEATHER_API_KEY / WEATHERAPI_COM_KEY，皆無 VITE_ 前綴），
 * 永遠不會出現在回應內容或前端 bundle 中。
 */

/** 以結構型別描述 Vercel/Node 的 req/res，避免為了型別而多裝一個 @vercel/node 相依套件（KISS） */
interface ProxyRequest {
  url?: string;
  method?: string;
}

interface ProxyResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

export default async function handler(req: ProxyRequest, res: ProxyResponse): Promise<void> {
  if (req.method && req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ code: 'method_not_allowed', message: '只接受 GET 請求' }));
    return;
  }

  const result = await handleWeatherProxy(req.url ?? '/api/weather', process.env as WeatherProxyEnv);

  res.statusCode = result.status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', result.cacheControl ?? 'no-store');
  res.end(JSON.stringify(result.body));
}
