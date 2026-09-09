import { createJsonEndpoint } from './_serverless.ts';
import { handleWeatherProxy } from './_weatherProxy.ts';

/**
 * /api/weather — Vercel Serverless Function：天氣 API 反向代理的入口。
 *
 * 這個檔案刻意只有一行邏輯：HTTP 的共通處理（方法檢查、環境變數注入、JSON 錯誤格式、
 * 例外兜底）都在 `_serverless.ts`，而代理的商業邏輯都在 `_weatherProxy.ts`（SRP）。
 * 因此本機的 Vite dev server 也能重複使用同一份邏輯（見 api/_routes.ts 與 vite.config.ts）。
 *
 * 支援的查詢：
 *   /api/weather?op=status                                  → 伺服器是否已設定金鑰
 *   /api/weather?op=current&lat=..&lon=..                   → 當前天氣
 *   /api/weather?op=forecast&lat=..&lon=..&days=..          → 多日預報
 *   /api/weather?op=geocode&q=..&limit=..                   → 城市名稱搜尋
 *   /api/weather?op=reverse&lat=..&lon=..                   → 由座標反查城市
 * 皆可加上 &provider=openweathermap|weatherapi 指定供應商（預設 openweathermap）。
 *
 * 金鑰只從伺服器端環境變數讀取（WEATHER_API_KEY / WEATHERAPI_COM_KEY，皆無 VITE_ 前綴），
 * 永遠不會出現在回應內容或前端 bundle 中。
 */
export default createJsonEndpoint(handleWeatherProxy, ['GET']);
