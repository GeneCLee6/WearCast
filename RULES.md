# WearCast 工程規範（RULES）

本文件是 WearCast 的工程規範，核心精神為 **SOLID、DRY、KISS**。所有規則都需與 `ARCHITECTURE.md` 的分層設計一致——本文件說明「為什麼這樣拆」，`ARCHITECTURE.md` 說明「實際資料夾與資料流長什麼樣子」。

## 1. SOLID 原則在 WearCast 的具體落地

### 1.1 SRP（單一職責原則）

每個模組/類別只做一件事，對應 `ARCHITECTURE.md` 的分層：

- **天氣資料抓取**：只負責呼叫第三方 API、把原始回應轉成 Domain 格式（`data/adapters/OpenWeatherMapAdapter.ts`）。它不知道快取策略，也不知道穿搭建議怎麼算。
- **快取**：只負責「資料存不存在、有沒有過期」（`data/cache/LocalStorageWeatherCache.ts`）。它不知道資料從哪個 API 來的。
- **穿搭建議邏輯**：只負責「給定天氣資料，算出建議」（`domain/usecases/GenerateOutfitSuggestion.ts`），是純函式，不碰網路、不碰儲存、不碰 UI。
- **UI 呈現**：只負責把已經算好的資料畫出來（`presentation/components/OutfitSuggestionCard.tsx`），不在元件裡寫「如果溫度 < 10 就顯示外套」這種判斷邏輯。

反例（禁止）：在 React 元件裡直接 `fetch()` 呼叫天氣 API，或在 API Adapter 裡順便判斷穿搭建議。

### 1.2 OCP（開放封閉原則）

新增功能時**擴充**而非**修改**既有程式碼：

- **新增天氣 API 供應商**（例如從 OpenWeatherMap 換成 WeatherAPI.com，或兩者並存）：只需新增一個實作 `WeatherApiClient` 介面的新 Adapter 類別（如 `WeatherApiComAdapter.ts`），不需要修改 `GetForecastForCity` 用例或任何 Application/Presentation 層程式碼。
- **新增一種穿搭規則**（例如加入「濕度過高提示排汗衣物」）：`GenerateOutfitSuggestion` 應以「規則清單」的方式組織（每條規則是一個獨立函式：輸入天氣資料、輸出建議或 null），新增規則只需在清單中新增一項，不需要改動既有規則的判斷邏輯。

### 1.3 LSP（里氏替換原則）

所有 `WeatherApiClient` 的具體實作（`OpenWeatherMapAdapter`、`WeatherApiComAdapter`）必須可以互相替換，且上層邏輯（`GetForecastForCity`、Application store）行為不受影響：

- 所有 Adapter 都必須回傳相同格式的 `WeatherForecast`（Domain 定義的型別），即使兩個第三方 API 的原始欄位、單位、命名完全不同。
- 若某個 Adapter 因為供應商限制而無法取得某欄位（例如免費方案沒有體感溫度），該欄位應回傳明確的 `undefined`/`null`，而不是回傳假資料或拋出破壞上層流程的例外。
- 任何 Adapter 都不可要求呼叫端額外做「這個供應商專屬」的判斷（例如 `if (provider === 'openweathermap') {...}` 不應出現在 Domain 或 Application 層）。

### 1.4 ISP（介面隔離原則）

介面依用途拆小，避免一個「萬用介面」強迫實作者實作用不到的方法：

- `WeatherApiClient`：只管天氣查詢（`getCurrentWeather`、`getForecast`）。
- `GeolocationProvider`：只管定位（若未來加入「使用目前位置」功能），與天氣查詢介面分離。一個只做天氣查詢的 Adapter 不需要被迫實作定位方法。
- `FavoriteCitiesRepository`：只管常用城市清單的讀寫，與 `WeatherCache`（只管天氣資料快取）分開，即使兩者現階段都用 localStorage 實作。

### 1.5 DIP（依賴反轉原則）

上層模組依賴抽象，不依賴具體實作：

- `GenerateOutfitSuggestion`（Domain 用例）與 Presentation 層元件都只依賴 `WeatherForecast`（Domain 定義的資料結構）與 `WeatherApiClient`（Domain 定義的介面），**完全不 import** 任何 API 廠商的 SDK 或原始回應型別。
- Application 層的 Zustand store 在初始化時，透過依賴注入的方式決定「現在要用哪個 Adapter」（例如依 `.env` 的 `VITE_WEATHER_PROVIDER` 選擇），Domain 用例本身不知道也不需要知道實際用的是哪一個供應商。
- 好處：未來想換 API 供應商、或想在測試中用假資料（Mock Adapter）取代真實 API，都不需要動到 Domain 或 Presentation 層的任何一行程式碼。

## 2. DRY（Don't Repeat Yourself）

WearCast 中容易重複、必須集中管理的邏輯：

| 容易重複的邏輯 | 集中管理位置 | 說明 |
|---|---|---|
| 溫度單位轉換（攝氏/華氏） | `src/shared/temperature.ts` | 所有需要顯示溫度的元件都呼叫同一個轉換函式，禁止在元件內各自寫 `* 9/5 + 32` |
| 日期/時間格式化 | `src/shared/dateFormat.ts` | 7 天預報的日期顯示、快取時間戳判斷都用同一套格式化工具 |
| 城市資料結構 | `src/domain/entities/City.ts` | 所有層（清單、搜尋、詳細頁）都使用同一個 `City` 型別，不允許各自定義相似但不同的城市物件形狀 |
| 預設城市清單（新竹、墨爾本） | `src/shared/constants.ts` | 只定義一次，`ManageFavoriteCities` 初始化邏輯與任何需要「重設為預設值」的功能都引用此常數 |
| API Key／環境變數讀取 | `src/config/env.ts` | 不允許在多個檔案各自呼叫 `import.meta.env.XXX` |
| 穿搭建議的判斷門檻值（如「幾度算冷」） | 定義在 `GenerateOutfitSuggestion` 所在模組的常數區塊，不散落在多個規則函式中各自硬編碼同一個數字 |

## 3. KISS（Keep It Simple, Stupid）

這是一個**個人小專案**，明確不做的事：

- 不需要微服務架構，整個 App 就是一個前端 SPA/PWA，沒有後端伺服器。
- 不需要複雜的 DI 容器框架（如 InversifyJS）；依賴注入用最簡單的方式（建構子參數或工廠函式）即可達成 DIP。
- 不提前打造多語系（i18n）框架；v1 文字直接寫繁體中文（或中英混用），需要時再重構，不要為了「可能用到」而先建置語系檔案系統。
- 不追求 100% 測試覆蓋率；只針對 Domain 層的核心規則寫測試（見第 5 節）。
- 不引入狀態管理以外的重型框架（如 Redux + Redux-Saga）；Zustand 足夠應付目前規模。
- 好的抽象要「剛好夠用」：介面拆分是為了因應「real 且已知」的擴充需求（多 API 供應商、多穿搭規則），不要為了假設中不會發生的需求（例如多語言、多帳號）預先設計抽象層。

## 4. 命名慣例

- 檔案命名：TypeScript 檔案採 PascalCase（元件、類別、型別，如 `CityCard.tsx`、`WeatherForecast.ts`），工具函式檔案採 camelCase（如 `dateFormat.ts`）。
- 型別/介面命名：介面不加 `I` 前綴（如 `WeatherApiClient`，非 `IWeatherApiClient`），保持 TypeScript 慣例簡潔。
- 用例（Use Case）命名：以動詞開頭、清楚表達意圖，如 `GetForecastForCity`、`GenerateOutfitSuggestion`。
- 常數命名：全大寫加底線（如 `DEFAULT_FAVORITE_CITIES`）。

## 5. 目錄組織原則

- 依 `ARCHITECTURE.md` 第 3 節的資料夾結構，**依「層」分資料夾，而非依「功能」分資料夾**（不做 feature-based 的過度切分，個人專案功能量不需要）。
- 任何新檔案先問：「這屬於 Domain（規則）、Data（外部資料存取）、Application（狀態整合）還是 Presentation（畫面）？」放錯層會導致依賴方向錯亂（例如 Domain 層 import React 元件即為錯誤訊號）。

## 6. 測試哲學

- **一定要測試**：`domain/usecases/GenerateOutfitSuggestion.ts` 及其規則清單——這是產品的核心賣點，邏輯錯誤會直接影響使用者體驗，且是純函式，測試成本低、報酬高。
- **建議測試**：`shared/` 下的工具函式（溫度轉換、日期格式化），因為容易寫錯邊界值（如 0 度、負溫度、跨日）。
- **不強制測試**：Presentation 層元件與樣式，個人專案以肉眼驗證為主，避免過度投入 UI 測試的維護成本（呼應 KISS）。
- 測試框架採 Vitest，測試檔案放在 `tests/` 下，鏡射 `src/` 的層級結構。

## 7. Commit 訊息風格

採用簡化版 Conventional Commits，格式：`<type>: <說明>`，說明可用中文：

- `feat: 新增城市搜尋功能`
- `fix: 修正墨爾本時區導致預報日期錯位`
- `refactor: 將穿搭建議規則拆成獨立函式清單`
- `docs: 更新 ARCHITECTURE 的資料夾結構`
- `test: 補上高溫情境的穿搭建議測試`

常用 type：`feat`、`fix`、`refactor`、`docs`、`test`、`chore`。個人專案不強制 commit 訊息長度或 body，但標題應清楚說明「做了什麼」而非「改了哪個檔案」。
