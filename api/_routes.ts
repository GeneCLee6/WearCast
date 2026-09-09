import type { ApiRouteHandler } from './_serverless.ts';
import { handleWeatherProxy } from './_weatherProxy.ts';

/**
 * 伺服器端路由表。
 *
 * 正式環境由 Vercel 依 `api/` 下的檔名自動對應（`api/weather.ts` → `/api/weather`），
 * 這張表是給「本機開發伺服器」用的——`vite dev` 不會執行 Vercel Function，
 * 因此 vite.config.ts 會照這張表把同一份 handler 掛成中介層。
 *
 * 新增一條伺服器端路由的完整步驟（例如 v2 的 AI 對話 `/api/chat`）：
 *   1. 新增 `api/_chatProxy.ts`，匯出一個 ApiRouteHandler。
 *   2. 新增 `api/chat.ts`：`export default createJsonEndpoint(handleChatProxy, ['POST'])`。
 *   3. 在下面這張表加一行。
 * 不需要修改 vite.config.ts，也不需要動到既有路由（OCP）。
 */
export const API_ROUTES: Record<string, ApiRouteHandler> = {
  '/api/weather': handleWeatherProxy,
};
