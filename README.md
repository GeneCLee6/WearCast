# WearCast 晴衣穿搭天氣

個人使用的天氣 App：常用城市天氣預報 ＋ 依天氣自動產生的穿搭建議。

完整規格請見專案內的規劃文件：`PRD.md`（產品需求）、`ARCHITECTURE.md`（技術架構）、`RULES.md`（工程規範）、`DESIGN.md`（視覺設計）、`CLAUDE.md`（給 AI 協作者的指引）。

## 技術棧

React + TypeScript + Vite（PWA）、Zustand 狀態管理、localStorage 持久化、Vitest 單元測試。詳細理由見 `ARCHITECTURE.md` 第 1 節。

## 天氣資料供應商：OpenWeatherMap

v1 選用 **OpenWeatherMap** 作為 `WeatherApiClient` 的實作（`src/data/adapters/OpenWeatherMapAdapter.ts`）：

- 免費方案（Current Weather + 5 day/3-hour Forecast）申請門檻低，不需要信用卡。
- 免費方案的預報端點是「未來 5 天、每 3 小時一筆」，本專案會將其聚合成「每日」預報，因此實際可用天數約 5–6 天，未必是 PRD 理想中的完整 7 天；若要 8 天逐日預報需升級到付費的 One Call API 3.0。
- 依 `ARCHITECTURE.md` 的 OCP/LSP 設計，未來要換成 WeatherAPI.com 或其他供應商，只需在 `src/data/adapters/` 新增一個實作 `WeatherApiClient` 介面的新 Adapter，不需要修改 Domain 或 Presentation 層。

## 安裝與設定

### 1. 安裝依賴

```bash
npm install
```

### 2. 設定環境變數（申請 API Key）

1. 複製 `.env.example` 為 `.env`：
   ```bash
   cp .env.example .env
   ```
2. 前往 [OpenWeatherMap](https://openweathermap.org/api) 註冊帳號（免費）。
3. 登入後到 [API keys](https://home.openweathermap.org/api_keys) 頁面建立一組 API Key。
   - 新申請的 Key 通常需要等待數分鐘到數小時才會啟用，若一開始收到 401 錯誤屬正常現象，稍後再試即可。
4. 將 Key 填入 `.env` 的 **`WEATHER_API_KEY`**。

> ⚠️ **注意變數名稱沒有 `VITE_` 前綴，這是刻意的。**
> Vite 會把所有 `VITE_` 開頭的變數「編譯進前端 JS bundle」，一旦部署上線，任何人打開 DevTools
> 都能讀到金鑰。因此 WearCast 的金鑰只放在伺服器端，由 `/api/weather` 這層反向代理
> （`api/weather.ts`）在伺服器上補進請求裡，瀏覽器永遠拿不到。詳見 [`DEPLOY.md`](DEPLOY.md)。

`.env` 已列在 `.gitignore`，不會被提交到版本控制。**未設定 API Key 時 App 仍可開啟**，會顯示明確的設定提示，不會白畫面或崩潰。

若還沒有 API Key、但想看到「有天氣資料」的畫面，可在 `.env` 加上 `VITE_USE_MOCK_WEATHER=true`
使用內建假資料（`src/data/adapters/MockWeatherApiClient.ts`，僅開發模式生效）。

### 3. 啟動開發伺服器

```bash
npm run dev
```

預設會在 `http://localhost:5173` 開啟（實際埠號以終端機輸出為準）。

`vite dev` 本身不會執行 Vercel 的 serverless function，因此 `vite.config.ts` 內建了一個開發用中介層，
直接掛上與正式環境同一份的代理邏輯——**不需要另外安裝或啟動 `vercel dev`**，`npm run dev` 就是完整可用的。

### 4. 執行測試

```bash
npm run test        # 跑一次所有測試
npm run test:watch  # 監看模式
```

核心的穿搭建議規則（`src/domain/usecases/GenerateOutfitSuggestion.ts`）、天氣資料取得流程（含快取/降級邏輯）、城市清單管理（含「至少保留 1 個城市」規則）、溫度與日期工具函式都有對應單元測試，見 `tests/` 目錄。

### 5. 建置與檢查

```bash
npm run build     # tsc 型別檢查 + vite build，輸出到 dist/
npm run typecheck # 只做型別檢查
npm run lint      # oxlint 靜態檢查
npm run preview   # 預覽 build 後的產物
npm run icons     # 由 public/favicon.svg 重新產生 PWA 的 PNG icon（改圖時才需要）
```

GitHub Actions（`.github/workflows/ci.yml`）在每次 push / PR 會自動跑上述 lint、build、test。

## 部署

部署到 Vercel 的完整步驟、環境變數設定、以及日後要掛自己網域（`wearcast.<你的網域>`）的做法，
見 [`DEPLOY.md`](DEPLOY.md)。

## 專案結構

依 `ARCHITECTURE.md` 第 3 節的分層架構（Domain / Data / Application / Presentation / shared / config），詳見該文件。

## 已知限制（v1 scaffold）

- OpenWeatherMap 免費方案的多日預報實際約 5–6 天，非完整 7 天（見上方說明）。
- PWA 圖示暫用現有的 `public/favicon.svg`（SVG），未另外產生多尺寸 PNG icon；正式上線前建議補上 192x192 / 512x512 PNG。
- 城市清單拖曳排序目前僅實作資料層邏輯（`ManageFavoriteCities.reorder`），UI 尚未做拖曳互動（v1.1 範圍，見 `PRD.md` 第 7 節）。
- 尚未經過瀏覽器實際操作驗證（開發環境無瀏覽器可用），僅驗證了型別檢查、建置、單元測試通過，以及 dev server 能正常回應 HTTP 請求。
