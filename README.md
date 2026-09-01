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
4. 將 Key 填入 `.env` 的 `VITE_WEATHER_API_KEY`。

`.env` 已列在 `.gitignore`，不會被提交到版本控制。**未設定 API Key 時 App 仍可開啟**，會顯示明確的設定提示，不會白畫面或崩潰。

### 3. 啟動開發伺服器

```bash
npm run dev
```

預設會在 `http://localhost:5173` 開啟（實際埠號以終端機輸出為準）。

### 4. 執行測試

```bash
npm run test        # 跑一次所有測試
npm run test:watch  # 監看模式
```

核心的穿搭建議規則（`src/domain/usecases/GenerateOutfitSuggestion.ts`）、天氣資料取得流程（含快取/降級邏輯）、城市清單管理（含「至少保留 1 個城市」規則）、溫度與日期工具函式都有對應單元測試，見 `tests/` 目錄。

### 5. 建置與檢查

```bash
npm run build   # tsc 型別檢查 + vite build，輸出到 dist/
npm run lint    # oxlint 靜態檢查
npm run preview # 預覽 build 後的產物
```

## 專案結構

依 `ARCHITECTURE.md` 第 3 節的分層架構（Domain / Data / Application / Presentation / shared / config），詳見該文件。

## 已知限制（v1 scaffold）

- OpenWeatherMap 免費方案的多日預報實際約 5–6 天，非完整 7 天（見上方說明）。
- PWA 圖示暫用現有的 `public/favicon.svg`（SVG），未另外產生多尺寸 PNG icon；正式上線前建議補上 192x192 / 512x512 PNG。
- 城市清單拖曳排序目前僅實作資料層邏輯（`ManageFavoriteCities.reorder`），UI 尚未做拖曳互動（v1.1 範圍，見 `PRD.md` 第 7 節）。
- 尚未經過瀏覽器實際操作驗證（開發環境無瀏覽器可用），僅驗證了型別檢查、建置、單元測試通過，以及 dev server 能正常回應 HTTP 請求。
