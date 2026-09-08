/**
 * 伺服器端路由的共用骨架（與執行環境無關）。
 * Shared plumbing for every server-side route: env reading, JSON error shape, method handling.
 *
 * 為什麼要抽這一層：目前只有 `/api/weather` 一條路由，但已規劃的 v2（AI 對話與搜尋 agent，
 * 見 PRD.md 第 7 節與 ARCHITECTURE.md 第 9 節）會再加上 `/api/chat`。
 * 把「讀環境變數、統一錯誤格式、擋非 GET/POST、寫回 JSON」抽成共用工具之後，
 * 新增一條路由只剩下「寫一個 handler + 在 _routes.ts 註冊一行」，
 * 不會變成一個什麼都塞的巨型 handler（SRP，見 RULES.md 1.1）。
 *
 * 檔名以底線開頭：Vercel 不會把 `api/_*.ts` 當成對外端點，只當成被 import 的模組。
 */

/** 伺服器端環境變數（絕對不可加 VITE_ 前綴，否則會被打包進前端） */
export interface ServerEnv {
  /** OpenWeatherMap 的 API Key */
  WEATHER_API_KEY?: string;
  /** WeatherAPI.com 的 API Key */
  WEATHERAPI_COM_KEY?: string;
  /**
   * 未來 v2 的 LLM 供應商金鑰也會放在這裡（同樣沒有 VITE_ 前綴）。
   * 目前尚未實作任何 AI 功能，僅先在型別上留下位置。
   */
  [key: string]: string | undefined;
}

export interface ApiResult {
  status: number;
  body: unknown;
  /** 回應的 Cache-Control；未指定時一律 no-store（對含個人化或即時性的資料較安全） */
  cacheControl?: string;
}

/**
 * 一條路由的核心邏輯：吃「請求 URL + 環境變數」，吐「狀態碼 + JSON body」。
 * 刻意不吃 req/res，才能同時被 Vercel Function 與 Vite dev server 重複使用，也才好寫測試。
 */
export type ApiRouteHandler = (requestUrl: string, env: ServerEnv) => Promise<ApiResult>;

/** 統一的錯誤格式：{ code, message }。code 給程式判斷，message 是可直接顯示給使用者的中文訊息。 */
export function jsonError(status: number, code: string, message: string): ApiResult {
  return { status, body: { code, message }, cacheControl: 'no-store' };
}

/** 讀取伺服器端環境變數。集中在此，避免各路由各自讀 process.env（DRY）。 */
export function readServerEnv(): ServerEnv {
  return process.env as ServerEnv;
}

/** 以結構型別描述 Vercel/Node 的 req/res，避免為了型別而多裝一個 @vercel/node 相依套件（KISS） */
export interface ServerlessRequest {
  url?: string;
  method?: string;
}

export interface ServerlessResponse {
  statusCode: number;
  setHeader(name: string, value: string): void;
  end(body?: string): void;
}

export function writeApiResult(res: ServerlessResponse, result: ApiResult): void {
  res.statusCode = result.status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', result.cacheControl ?? 'no-store');
  // 這些端點只給同網域的前端使用，不開放跨來源呼叫，因此刻意「不」設定 CORS 標頭。
  // 若未來真的需要開放，請在此明確列出允許的來源，不要用 *。
  res.setHeader('x-content-type-options', 'nosniff');
  res.end(JSON.stringify(result.body));
}

/**
 * 把一個 ApiRouteHandler 包成 Vercel Serverless Function 的預設匯出。
 * 負責方法檢查、環境變數注入、未預期例外的兜底，讓每個 route 檔案只剩一行。
 */
export function createJsonEndpoint(handler: ApiRouteHandler, allowedMethods: string[] = ['GET']) {
  return async function endpoint(req: ServerlessRequest, res: ServerlessResponse): Promise<void> {
    if (req.method && !allowedMethods.includes(req.method)) {
      writeApiResult(res, jsonError(405, 'method_not_allowed', `只接受 ${allowedMethods.join(' / ')} 請求`));
      return;
    }

    try {
      writeApiResult(res, await handler(req.url ?? '/', readServerEnv()));
    } catch {
      // 不把原始例外內容回傳，避免堆疊訊息中夾帶環境資訊外流
      writeApiResult(res, jsonError(500, 'internal_error', '伺服器發生未預期的錯誤，請稍後再試'));
    }
  };
}
