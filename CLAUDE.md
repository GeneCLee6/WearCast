# CLAUDE.md — WearCast

給 Claude Code 在此專案工作時的指引。

## 專案簡介

WearCast（晴衣穿搭天氣）：個人使用的天氣 App，核心功能是「常用城市天氣預報」＋「根據天氣自動產生穿搭建議」。非商業產品，單一使用者（開發者本人）。

## 技術棧摘要

完整技術選型與理由請見 `ARCHITECTURE.md` 第 1 節，不在此重複，摘要如下：React + TypeScript + Vite（PWA）、Zustand 狀態管理、localStorage 持久化。分層架構（Presentation / Application / Domain / Data）詳見 `ARCHITECTURE.md` 第 2、3 節。

## 目前專案狀態

- 已完成第一版程式碼 scaffold（React + TypeScript + Vite，四層架構、Zustand store、OpenWeatherMap Adapter、Vitest 測試）。
- 常用指令：
  - 安裝依賴：`npm install`
  - 開發模式啟動：`npm run dev`
  - 建置（含 TypeScript 型別檢查）：`npm run build`
  - 測試（Vitest）：`npm run test`（單次）／`npm run test:watch`（監看模式）
  - Lint：`npm run lint`（oxlint）
  - 預覽建置產物：`npm run preview`
- 使用天氣 API 前需設定 `.env`（複製 `.env.example`，填入 `VITE_WEATHER_API_KEY`），詳見 `README.md`。
- 已知限制與後續待辦（拖曳排序 UI、7 天預報受免費 API 方案限制等）見 `README.md`「已知限制」段落。

## 開發規範（不重述，直接參照）

- 撰寫任何程式碼前，先確認符合 `RULES.md` 的 SOLID / DRY / KISS 具體規則（該文件已針對本專案給出對應範例，不是抽象理論）。
- 檔案該放哪一層、資料夾結構、資料流方向，一律以 `ARCHITECTURE.md` 為準。新增檔案前先判斷它屬於 Domain / Data / Application / Presentation 哪一層。
- 若某個改動看起來會讓某一層依賴到不該依賴的層（例如 Domain 層 import React 或某個 API SDK），視為架構違規，應先重新檢視設計而非直接動手改。

## 核心賣點——修改時務必小心

以下是本專案的核心賣點，修改相關程式碼時要特別謹慎，避免破壞：

1. **預設常用城市**：新竹（Hsinchu, Taiwan）與墨爾本（Melbourne, Australia）為預設值，定義在 `src/shared/constants.ts`（見 `ARCHITECTURE.md`）。任何常用城市清單相關的重構，都不可讓這兩個預設城市消失，且清單邏輯需保證「至少保留 1 個城市」。
2. **穿搭建議產生邏輯**：`domain/usecases/GenerateOutfitSuggestion.ts`，是純函式規則清單。修改或新增規則時，優先「新增規則」而非「修改既有規則的判斷式」（呼應 `RULES.md` OCP 段落），並補上對應單元測試。

## 機密資訊處理

- API Key（OpenWeatherMap / WeatherAPI.com 等）一律透過 `.env`（`VITE_` 前綴）管理，讀取邏輯集中在 `src/config/env.ts`。
- **絕對不可**將 API Key 寫死在程式碼、commit 進版本控制，或出現在文件範例中的真實金鑰。`.env` 必須列在 `.gitignore`。

## 新增功能時該去哪裡（呼應 ARCHITECTURE.md）

| 想做的事 | 該去的目錄／該遵循的介面 |
|---|---|
| 新增一個天氣 API 供應商 | 在 `src/data/adapters/` 新增一個實作 `WeatherApiClient` 介面（`src/domain/interfaces/WeatherApiClient.ts`）的新 Adapter，不修改 Domain 用例 |
| 新增一種穿搭建議規則 | 在 `GenerateOutfitSuggestion` 的規則清單中新增一個規則函式，並在 `tests/domain/` 補上對應測試 |
| 新增一個畫面/元件 | 放在 `src/presentation/pages/` 或 `src/presentation/components/`，透過 Application 層的 store/hooks 取得資料，不直接呼叫 API 或讀寫 localStorage |
| 新增城市清單相關功能（如收藏排序） | Domain 邏輯放 `domain/usecases/ManageFavoriteCities.ts`，持久化實作放 `data/repositories/LocalStorageFavoriteCitiesRepository.ts` |
| 調整視覺樣式/配色 | 先查 `DESIGN.md` 是否已定義對應色票/元件規範，避免自創與既有風格不一致的樣式 |
