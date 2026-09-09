# CLAUDE.md — WearCast

給 Claude Code 在此專案工作時的指引。

## 專案簡介

WearCast（晴衣穿搭天氣）：個人使用的天氣 App，核心功能是「常用城市天氣預報」＋「根據天氣自動產生穿搭建議」。非商業產品，單一使用者（開發者本人）。

## 技術棧摘要

完整技術選型與理由請見 `ARCHITECTURE.md` 第 1 節，不在此重複，摘要如下：React + TypeScript + Vite（PWA）、Zustand 狀態管理、localStorage 持久化。分層架構（Presentation / Application / Domain / Data）詳見 `ARCHITECTURE.md` 第 2、3 節。

## 目前專案狀態

- MVP + v1.1 + v1.2 的功能皆已實作完成（見 `PRD.md` 第 7 節），並經過瀏覽器實際操作驗證。
- 常用指令：
  - 安裝依賴：`npm install`
  - 開發模式啟動：`npm run dev`（內建 `/api/weather` 代理，不需要 `vercel dev`）
  - 建置（含 TypeScript 型別檢查）：`npm run build`
  - 型別檢查：`npm run typecheck`
  - 測試（Vitest）：`npm run test`（單次）／`npm run test:watch`（監看模式）
  - Lint：`npm run lint`（oxlint）
  - 預覽建置產物：`npm run preview`
  - 重新產生 PWA 圖示：`npm run icons`（只有改 `public/favicon.svg` 時才需要）
- **API Key 一律是伺服器端環境變數 `WEATHER_API_KEY`（沒有 `VITE_` 前綴）**，
  由 `api/weather.ts` 的反向代理使用；前端絕不持有金鑰。設定方式見 `README.md` 與 `DEPLOY.md`。
- 沒有金鑰時可用 `VITE_USE_MOCK_WEATHER=true`（僅開發模式）以假資料驗證畫面。
- 已用真實 OpenWeatherMap 金鑰端到端驗證過（`/api/weather` 代理回傳實際資料，
  且已確認金鑰字串不存在於 `dist/` 產物中）。**尚未部署到 Vercel**；
  其餘已知限制見 `README.md`「已知限制」段落。
- **注意：OpenWeatherMap 免費方案不提供 UV 指數**（`OpenWeatherMapAdapter` 的 `uvIndex` 恆為 `undefined`），
  因此三條 UV 規則在真實資料下永遠不會觸發，只有 mock 模式看得到。要讓它們生效需要
  改用 One Call API 3.0（付費）或另接一個提供 UV 的來源。
- 測試現況：Domain、shared、Data（含兩個 Adapter 與定位）、Presentation 元件、
  以及 `api/` 反向代理與共用骨架都有測試，`tests/` 鏡射 `src/` 的層級結構。
- 版面為整頁響應式（側欄 + 主內容），斷點與區域定義見 `DESIGN.md` 3.0。
  **改任何寬螢幕版面前，先確認 `< 1024px` 的手機單欄流程不會退步**（這是 PWA 的主要使用情境）。
- **下一步方向（尚未實作）**：擴充成 AI 對話與搜尋 agent，需求見 `PRD.md` 第 8 節、
  架構落點見 `ARCHITECTURE.md` 第 9 節。目前程式碼中沒有任何 AI 實作，也沒有 LLM SDK 相依套件；
  版面與 `api/` 的共用骨架已預先為此留好位置。

## 開發規範（不重述，直接參照）

- 撰寫任何程式碼前，先確認符合 `RULES.md` 的 SOLID / DRY / KISS 具體規則（該文件已針對本專案給出對應範例，不是抽象理論）。
- 檔案該放哪一層、資料夾結構、資料流方向，一律以 `ARCHITECTURE.md` 為準。新增檔案前先判斷它屬於 Domain / Data / Application / Presentation 哪一層。
- 若某個改動看起來會讓某一層依賴到不該依賴的層（例如 Domain 層 import React 或某個 API SDK），視為架構違規，應先重新檢視設計而非直接動手改。

## 核心賣點——修改時務必小心

以下是本專案的核心賣點，修改相關程式碼時要特別謹慎，避免破壞：

1. **預設常用城市**：新竹（Hsinchu, Taiwan）與墨爾本（Melbourne, Australia）為預設值，定義在 `src/shared/constants.ts`（見 `ARCHITECTURE.md`）。任何常用城市清單相關的重構，都不可讓這兩個預設城市消失，且清單邏輯需保證「至少保留 1 個城市」。
2. **穿搭建議產生邏輯**：`domain/usecases/GenerateOutfitSuggestion.ts`，是純函式規則清單。修改或新增規則時，優先「新增規則」而非「修改既有規則的判斷式」（呼應 `RULES.md` OCP 段落），並補上對應單元測試。

## 機密資訊處理

- **API Key 絕對不可使用 `VITE_` 前綴。** Vite 會把 `VITE_` 開頭的變數編譯進前端 JS bundle，
  部署後任何人都能從 DevTools 讀到。金鑰一律使用無前綴的伺服器端變數（`WEATHER_API_KEY`、
  `WEATHERAPI_COM_KEY`），只在 `api/_weatherProxy.ts` 中讀取。
- `src/config/env.ts` 只放「可以公開」的設定（如 `VITE_WEATHER_PROVIDER`），不再持有任何金鑰。
- 新增天氣供應商時，也必須把它的金鑰加在 `api/_weatherProxy.ts` 的 `PROVIDERS` 註冊表中，
  不可讓前端 Adapter 直接持有金鑰或直接呼叫第三方 API。
- **絕對不可**將 API Key 寫死在程式碼、commit 進版本控制，或出現在文件範例中的真實金鑰。`.env` 必須列在 `.gitignore`。

## 新增功能時該去哪裡（呼應 ARCHITECTURE.md）

| 想做的事 | 該去的目錄／該遵循的介面 |
|---|---|
| 新增一個天氣 API 供應商 | 在 `src/data/adapters/` 新增一個實作 `WeatherApiClient` 介面（`src/domain/interfaces/WeatherApiClient.ts`）的新 Adapter（可參考 `WeatherApiComAdapter.ts`），在 `api/_weatherProxy.ts` 的 `PROVIDERS` 加上對應端點與金鑰，並在 `useWeatherStore` 的 `resolveWeatherApiClient` 加一行；不修改 Domain 用例 |
| 新增一種穿搭建議規則 | 在 `GenerateOutfitSuggestion` 的規則清單中新增一個規則函式，並在 `tests/domain/` 補上對應測試 |
| 新增一個畫面/元件 | 放在 `src/presentation/pages/` 或 `src/presentation/components/`，透過 Application 層的 store/hooks 取得資料，不直接呼叫 API 或讀寫 localStorage |
| 新增城市清單相關功能（如收藏排序） | Domain 邏輯放 `domain/usecases/ManageFavoriteCities.ts`，持久化實作放 `data/repositories/LocalStorageFavoriteCitiesRepository.ts` |
| 調整視覺樣式/配色 | 先查 `DESIGN.md` 是否已定義對應色票/元件規範，避免自創與既有風格不一致的樣式 |
| 新增一個畫面/路由 | 在 `src/App.tsx` 的 `<Routes>` 加一條路由，並用薄的 Route 元件把網址參數轉成頁面 props（頁面元件本身不認識 router，測試才不需要包 Router） |
| 新增一條伺服器端路由（如未來的 `/api/chat`） | 新增 `api/_<name>Proxy.ts` 匯出 `ApiRouteHandler`、新增 `api/<name>.ts` 用 `createJsonEndpoint` 包起來、在 `api/_routes.ts` 加一行；不需要動 `vite.config.ts` 或既有路由 |
| 部署、環境變數、網域設定 | 見 `DEPLOY.md` |
