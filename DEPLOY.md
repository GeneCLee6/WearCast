# WearCast 部署指南（Vercel）

本文件說明如何把 WearCast 部署到 Vercel，以及 API Key 的正確保管方式。

## 0. 先理解：為什麼一定要有 `/api/weather` 這層代理

Vite 只會把 **`VITE_` 前綴**的環境變數注入前端程式碼，而注入的方式是「**編譯進 JS bundle**」。
也就是說，只要用 `VITE_WEATHER_API_KEY` 管理金鑰，網站一上線，任何人打開 DevTools 搜尋
bundle 就能拿到你的 OpenWeatherMap 金鑰，額度會被別人用光。

因此 WearCast 的架構是：

```
瀏覽器  ──►  /api/weather（Vercel Serverless Function，同網域）  ──►  OpenWeatherMap
             ▲ 在這裡才補上 WEATHER_API_KEY（伺服器端環境變數）
```

- `api/weather.ts`：Vercel Serverless Function 入口（只負責接 HTTP）。
- `api/_weatherProxy.ts`：與執行環境無關的核心邏輯（參數驗證、供應商註冊表、錯誤轉換）。
  檔名以 `_` 開頭，Vercel 不會把它當成對外端點。
- 前端的 `OpenWeatherMapAdapter` 只呼叫 `/api/weather`，**不持有任何金鑰**；
  `WeatherApiClient` 介面完全沒變，Domain 層不受影響。

## 1. 本機開發

`vite dev` 預設不會執行 Vercel 的 serverless function，所以 `vite.config.ts` 內建了一個
dev/preview 中介層（`wearcastWeatherApiPlugin`），直接掛上同一份 `handleWeatherProxy` 邏輯。

```bash
cp .env.example .env      # 然後在 .env 填入 WEATHER_API_KEY（注意：沒有 VITE_ 前綴）
npm install
npm run dev               # http://localhost:5173，/api/weather 可直接使用
```

不需要安裝 `vercel` CLI。若你想以「和正式環境完全一致」的方式驗證 serverless function 本身，
也可以改用：

```bash
npm i -g vercel
vercel dev
```

兩者行為相同，日常開發用 `npm run dev` 即可。

### 沒有 API Key 時怎麼開發？

App 在未設定金鑰時會顯示明確的設定引導橫幅，不會白畫面。若想看到「有天氣資料」的畫面，
可在 `.env` 加上 `VITE_USE_MOCK_WEATHER=true` 使用假資料（僅開發模式生效，正式建置一律忽略）。

## 2. 部署到 Vercel（預設 *.vercel.app 網址）

1. 到 <https://vercel.com> 用 GitHub 帳號登入，選 **Add New… → Project**，
   匯入 `GeneCLee6/wearcast` repo。
2. Framework Preset 會自動偵測為 **Vite**；Build Command `npm run build`、
   Output Directory `dist` 已寫在 `vercel.json`，不需要手動改。
3. 在 **Settings → Environment Variables** 新增（Production / Preview / Development 都要勾）：

   | Name | Value | 說明 |
   |---|---|---|
   | `WEATHER_API_KEY` | 你的 OpenWeatherMap 金鑰 | **不要**加 `VITE_` 前綴 |
   | `VITE_WEATHER_PROVIDER` | `openweathermap` | 可省略，預設就是這個值 |
   | `WEATHERAPI_COM_KEY` | 你的 WeatherAPI.com 金鑰 | 只有切換到 `weatherapi` 供應商時才需要 |

4. 按 **Deploy**。完成後會拿到類似 `https://wearcast-xxxx.vercel.app` 的網址。
5. 驗證：開啟 `https://<你的網址>/api/weather?op=status`，應回傳
   `{"providers":{"openweathermap":true,...},"configured":true}`。
   若 `configured` 是 `false`，代表環境變數沒設好或沒有重新部署（改完環境變數要 Redeploy 一次）。

> ⚠️ 改完環境變數後一定要重新部署，Vercel 不會自動套用到既有的 deployment。

## 3. （之後才做）掛上自己的網域 `wearcast.<你的網域>`

**目前還沒有自己的網域，所以這一節先不做，等買了網域再回來照做。**

前置作業：先在任一註冊商（Cloudflare Registrar、Namecheap、Google Domains 之類）
買下一個網域，例如 `example.com`。

建議做法是「**一個專案一個子網域**」，各專案在 Vercel 各自獨立，互不影響：

1. 在 Vercel 打開 **wearcast** 這個專案 → **Settings → Domains**。
2. 輸入 `wearcast.example.com` → **Add**。
3. Vercel 會顯示要新增的 DNS 記錄。到你的網域註冊商 DNS 設定頁新增：

   | Type | Name | Value | TTL |
   |---|---|---|---|
   | `CNAME` | `wearcast` | `cname.vercel-dns.com` | Auto / 3600 |

   （若日後要把根網域 `example.com` 也指向某個 Vercel 專案，那個要用 `A` 記錄指向
   Vercel 提供的 IP，而不是 CNAME——根網域不能用 CNAME。子網域一律用 CNAME 即可。）
4. 回到 Vercel 的 Domains 頁面等待驗證（通常幾分鐘，DNS 快取最久可能要幾小時）。
   驗證通過後 Vercel 會自動簽發並續期 Let's Encrypt 的 HTTPS 憑證，不需要手動處理。
5. 驗證完成後 `https://wearcast.example.com` 即可使用，原本的 `*.vercel.app` 網址仍然有效。

其他專案（GeneLab、CoverCompass…）也一樣，各自建立 Vercel 專案並新增
`<專案名>.example.com` 的 CNAME 即可，不需要共用同一個 Vercel 專案。

## 4. 部署後檢查清單

- [ ] `https://<網址>/` 可正常開啟，沒有「尚未設定天氣 API Key」橫幅。
- [ ] 新竹、墨爾本兩張卡片顯示真實溫度。
- [ ] `https://<網址>/api/weather?op=status` 回傳 `configured: true`。
- [ ] 在 DevTools 的 Network 中確認前端**只**呼叫自家的 `/api/weather`，
      沒有任何對 `api.openweathermap.org` 的直接請求。
- [ ] 在 DevTools 的 Sources 搜尋你的金鑰字串，**必須找不到**（這是這次安全性修正的重點）。
- [ ] 手機瀏覽器可「加入主畫面」，圖示正常（`public/icons/` 的 192/512 PNG）。
