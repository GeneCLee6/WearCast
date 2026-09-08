# WearCast 系統架構文件（ARCHITECTURE）

## 1. 技術棧選型

| 項目 | 選型 | 理由 |
|---|---|---|
| 前端框架 | **React + TypeScript + Vite** | 生態成熟、上手快，個人專案不需要 SSR，Vite 開發體驗與建置速度佳 |
| 應用形態 | **PWA（Progressive Web App）** | 可「加入主畫面」在手機上使用，避免上架 App Store/Google Play 的審核與帳號成本，符合個人專案定位 |
| 狀態管理 | **Zustand** | 比 Redux 輕量，比純 Context 更適合管理跨元件的天氣資料與城市清單狀態，API 簡單、無樣板程式碼 |
| 本地持久化 | **localStorage**（封裝於 Data 層） | 常用城市清單、快取資料量小，不需要 IndexedDB 的複雜度 |
| 樣式 | CSS Modules 或 Tailwind CSS（擇一，開發時定案即可） | 個人專案不需要 CSS-in-JS 的額外複雜度 |
| 測試 | Vitest（單元測試） | 與 Vite 生態一致，設定成本低 |

**為何不選 Flutter / React Native：** 個人專案以「網頁瀏覽器＋PWA 安裝」即可滿足使用情境（本人在手機/桌機上查看），不需要原生 API（如背景推播、原生感測器）。React + TypeScript 也讓文件、規範、程式碼三者的心智模型一致（TypeScript 型別即文件），並降低個人維護的環境複雜度（不需要處理 Xcode/Android Studio 建置鏈）。

## 2. 分層架構設計（簡化版 Clean Architecture）

架構由外而內分四層，**依賴方向永遠指向內層**（Presentation → Application → Domain ← Data，Domain 不依賴任何其他層）：

```
┌─────────────────────────────────────────┐
│  Presentation 層（UI 元件、畫面）          │
│  依賴 → Application 層                    │
└─────────────────────────────────────────┘
                 │
┌─────────────────────────────────────────┐
│  Application / ViewModel 層               │
│  （狀態管理、資料整合、呼叫 Domain 用例）    │
│  依賴 → Domain 層                         │
└─────────────────────────────────────────┘
                 │
┌─────────────────────────────────────────┐
│  Domain 層（實體、用例、抽象介面）          │
│  不依賴任何外層，只定義「規則」與「合約」    │
└─────────────────────────────────────────┘
                 ▲
                 │ 實作介面（依賴反轉）
┌─────────────────────────────────────────┐
│  Data 層（API Adapter、快取、持久化）       │
│  依賴 → Domain 層的介面定義                │
└─────────────────────────────────────────┘
```

### 2.1 Presentation 層

- React 元件與畫面（城市清單頁、城市詳細預報頁、穿搭建議卡片、設定頁）。
- 只負責渲染與使用者互動，不包含業務邏輯（例如不在元件內判斷「幾度該穿外套」）。
- 透過 Application 層的 hooks/store 取得已經整理好的資料。

### 2.2 Application / ViewModel 層

- 以 Zustand store 或自訂 hooks 實作，負責：
  - 呼叫 Domain 層用例（如 `GetForecastForCity`、`GenerateOutfitSuggestion`）。
  - 整合多個城市的資料狀態、loading/error 狀態管理。
  - 決定何時觸發重新整理（例如 App 回到前景且快取過期）。
- 不直接呼叫 API 或操作 localStorage，一律透過 Domain 層定義的介面。

### 2.3 Domain 層（核心，不依賴任何框架或外部套件）

**核心實體（Entities）：**

- `City`：城市代表資料，含 id、名稱（中/英）、經緯度或 API 專用城市代碼、使用者排序值。
- `WeatherForecast`：單一時間點或單日天氣資料，含溫度、天氣狀況代碼、降雨機率、濕度、風速、時間戳。
- `OutfitSuggestion`：穿搭建議結果，含建議文字清單、對應圖示 key、觸發原因（供除錯與未來擴充）。

**核心用例（Use Cases）：**

- `GetForecastForCity(city)`：透過 `WeatherApiClient` 介面取得指定城市的當前天氣與多日預報，內部會先詢問快取層。
- `GenerateOutfitSuggestion(forecast)`：純函式邏輯，輸入 `WeatherForecast`，輸出 `OutfitSuggestion`，不依賴任何 I/O。
- `ManageFavoriteCities`：新增/刪除/排序常用城市清單的邏輯（呼叫 Domain 定義的持久化介面）。

**核心抽象介面（Interfaces，定義在 Domain 層，由 Data 層實作）：**

- `WeatherApiClient`：`getCurrentWeather(city)`、`getForecast(city, days)`。
- `GeolocationProvider`（若未來支援定位）：與天氣查詢介面分離（見 `RULES.md` ISP 段落）。
- `FavoriteCitiesRepository`：`load()`、`save(cities)`。
- `WeatherCache`：`get(cityId)`、`set(cityId, data, expiresAt)`。

### 2.4 Data 層

- `WeatherApiClient` 的具體實作（例如 `OpenWeatherMapAdapter`、`WeatherApiComAdapter`），負責把第三方 API 的原始回應轉換成 Domain 的 `WeatherForecast` 格式。
- `LocalStorageFavoriteCitiesRepository`：以 localStorage 實作 `FavoriteCitiesRepository`。
- `LocalStorageWeatherCache`：以 localStorage 實作 `WeatherCache`，含過期時間判斷。
- 只有這一層知道「資料實際存在哪裡、長什麼原始格式」，其餘層完全不接觸第三方 API 的原始 JSON 結構。

## 3. 資料夾結構建議

```
WearCast/
├── PRD.md
├── RULES.md
├── ARCHITECTURE.md
├── CLAUDE.md
├── DESIGN.md
├── DEPLOY.md                     # 部署步驟與環境變數設定
├── .env.example
├── vercel.json
├── api/                          # Vercel Serverless Function（唯一接觸 API Key 的地方）
│   ├── weather.ts                # HTTP 入口
│   └── _weatherProxy.ts          # 與執行環境無關的核心邏輯（Vite dev server 也共用）
├── scripts/
│   └── generate-icons.mjs        # 由 favicon.svg 產生 PWA 的 PNG icon
├── src/
│   ├── domain/
│   │   ├── entities/
│   │   │   ├── City.ts
│   │   │   ├── WeatherForecast.ts
│   │   │   └── OutfitSuggestion.ts
│   │   ├── interfaces/
│   │   │   ├── WeatherApiClient.ts
│   │   │   ├── GeolocationProvider.ts
│   │   │   ├── FavoriteCitiesRepository.ts
│   │   │   └── WeatherCache.ts
│   │   └── usecases/
│   │       ├── GetForecastForCity.ts
│   │       ├── GenerateOutfitSuggestion.ts
│   │       └── ManageFavoriteCities.ts
│   ├── data/
│   │   ├── adapters/
│   │   │   ├── OpenWeatherMapAdapter.ts
│   │   │   ├── OpenWeatherMapGeocoding.ts
│   │   │   ├── WeatherApiComAdapter.ts
│   │   │   ├── BrowserGeolocationProvider.ts
│   │   │   ├── MockWeatherApiClient.ts   # 開發/測試專用假資料
│   │   │   └── weatherProxyClient.ts     # 呼叫自家 /api/weather 的共用工具
│   │   ├── cache/
│   │   │   └── LocalStorageWeatherCache.ts
│   │   └── repositories/
│   │       └── LocalStorageFavoriteCitiesRepository.ts
│   ├── application/
│   │   └── stores/
│   │       ├── useFavoriteCitiesStore.ts
│   │       ├── useWeatherStore.ts
│   │       └── useApiStatusStore.ts
│   ├── presentation/
│   │   ├── pages/
│   │   │   ├── CityListPage.tsx
│   │   │   └── CityDetailPage.tsx
│   │   ├── components/
│   │   │   ├── CityCard.tsx
│   │   │   ├── ForecastList.tsx
│   │   │   └── OutfitSuggestionCard.tsx
│   │   └── hooks/
│   │       ├── useOutfitSuggestion.ts
│   │       ├── useTheme.ts
│   │       ├── useTemperatureUnit.ts
│   │       └── useDragReorder.ts
│   ├── shared/
│   │   ├── temperature.ts        # 攝氏/華氏轉換，集中管理（DRY）
│   │   ├── dateFormat.ts         # 日期/時間格式化，集中管理（DRY）
│   │   └── constants.ts          # 預設城市（新竹、墨爾本）等常數
│   └── config/
│       └── env.ts                # 讀取 .env 的 API Key 設定
└── tests/                        # 鏡射 src/ 的層級結構
    ├── domain/
    ├── shared/
    ├── data/
    ├── presentation/
    └── api/
```

## 4. 資料流說明

1. 使用者開啟 App → Application 層透過 `FavoriteCitiesRepository` 讀取常用城市清單（預設含新竹、墨爾本）。
2. 對清單中每個城市，Application 層呼叫 Domain 用例 `GetForecastForCity(city)`。
3. `GetForecastForCity` 內部先查詢 `WeatherCache`：
   - 快取有效 → 直接回傳快取資料。
   - 快取失效/不存在 → 透過 `WeatherApiClient`（實際是某個 Adapter）向第三方 API 取得資料，成功後寫入快取再回傳。
4. Application 層將取得的 `WeatherForecast` 丟給 `GenerateOutfitSuggestion` 用例，運算出 `OutfitSuggestion`。
5. Presentation 層從 Application 層的 store 讀取整合好的資料（天氣 + 穿搭建議），渲染城市卡片/詳細頁。
6. 若步驟 3 的 API 呼叫失敗，`GetForecastForCity` 回傳「最後一次快取資料 + 錯誤旗標」，由 Presentation 層顯示降級提示（詳見第 6 節）。

## 5. API Key／設定管理方式

**關鍵前提：`VITE_` 前綴的變數會被編譯進前端 bundle，等同公開。** 因此設定分成兩類：

| 類別 | 範例 | 讀取位置 | 說明 |
|---|---|---|---|
| 機密（API Key） | `WEATHER_API_KEY`、`WEATHERAPI_COM_KEY` | `api/_weatherProxy.ts`（伺服器端） | **無** `VITE_` 前綴，前端永遠拿不到 |
| 非機密（行為設定） | `VITE_WEATHER_PROVIDER`、`VITE_USE_MOCK_WEATHER` | `src/config/env.ts` | 可以被讀到也無所謂 |

- 瀏覽器不直接呼叫第三方天氣 API，而是呼叫同網域的 `/api/weather` 反向代理
  （Vercel Serverless Function：`api/weather.ts`，核心邏輯在 `api/_weatherProxy.ts`），
  由伺服器端補上金鑰後再轉發。前端的 Adapter 因此**完全不持有金鑰**，`WeatherApiClient`
  介面與 Domain 層不受任何影響。
- 前端若需要知道「伺服器有沒有設定金鑰」（用來顯示設定引導畫面），透過
  `/api/weather?op=status` 詢問，回應只有布林值，不含金鑰內容。
- 專案根目錄提供 `.env.example` 作為範本（不含真實金鑰）。
- `.env` 必須加入 `.gitignore`，**不可提交到版本控制**。
- `src/config/env.ts` 集中讀取前端環境變數並提供型別化的設定物件，其餘程式碼一律透過此模組取得設定，不直接讀 `import.meta.env`（避免設定讀取邏輯散落各處，呼應 DRY）。
- 部署與環境變數的實際設定步驟見 `DEPLOY.md`。

## 6. 錯誤處理與快取策略

| 情境 | 處理方式 |
|---|---|
| 快取有效期 | 建議 15–30 分鐘，過期後下次查詢才會重新打 API |
| API 逾時/伺服器錯誤 | 回傳最後一次快取資料（若有），並標記 `isStale: true`，Presentation 層顯示「資料可能非最新」提示 |
| API 額度用盡（429 等） | 同上降級處理，並在 UI 提示「已達 API 查詢上限，稍後再試」，避免持續重試耗用額度 |
| 完全無快取且 API 失敗 | 顯示明確錯誤訊息與「重試」按鈕，不可白畫面或未捕捉例外 |
| 新增城市時查無資料 | 提示使用者確認城市名稱，不寫入無效城市到清單 |

## 7. 測試策略

- **必須單元測試**：Domain 層（尤其 `GenerateOutfitSuggestion` 的規則邏輯）、`shared/` 下的工具函式（溫度轉換、日期格式化）。這些是純函式，最容易也最需要用測試保證正確性。
- **建議測試**：Data 層的 Adapter（可用假資料驗證第三方 API 回應轉換成 Domain 格式的邏輯是否正確），不需要真的打線上 API。
- **不強制測試**：Presentation 層 UI 元件（個人專案以手動驗證為主，符合 `RULES.md` 的 KISS 原則）。
- **不需要 E2E 測試框架**：專案規模與使用情境（個人單一使用者）不值得投入 E2E 自動化的維護成本。
- **例外：`api/` 反向代理必須測試**。雖然它不是 Domain 層，但它是「API Key 不外洩」的守門員，
  錯了會直接造成金鑰外流或額度被盜用，屬於安全性關鍵邏輯（見 `tests/api/weatherProxy.test.ts`）。

## 8. 與 RULES.md 的對應關係

本文件的分層設計是 `RULES.md` 中 SOLID 原則的具體落地：

- **SRP** → 對應第 2 節四層職責切分（資料抓取 vs 快取 vs 穿搭邏輯 vs UI）。
- **OCP** → 對應 Data 層 Adapter 可新增而不修改 Domain 用例；`GenerateOutfitSuggestion` 的規則可用策略清單擴充。
- **LSP** → 對應 `WeatherApiClient` 的所有 Adapter 實作必須可互相替換。
- **ISP** → 對應 `WeatherApiClient` 與 `GeolocationProvider` 分離為獨立介面。
- **DIP** → 對應 Application/Domain 層只依賴 Domain 定義的介面，不依賴 Data 層的具體實作（見第 2.3、2.4 節的箭頭方向）。

詳細範例請見 `RULES.md`。
