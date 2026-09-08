import { useEffect } from 'react';
import { Navigate, useLocation, useMatch, useNavigate } from 'react-router-dom';
import './App.css';
import { CityListPage } from './presentation/pages/CityListPage';
import { CityDetailPage } from './presentation/pages/CityDetailPage';
import { useTheme } from './presentation/hooks/useTheme';
import { useTemperatureUnit } from './presentation/hooks/useTemperatureUnit';
import { useApiStatusStore } from './application/stores/useApiStatusStore';

/**
 * App：整頁版面的外框（app shell）與路由。
 *
 * 版面決策（見 DESIGN.md 第 3 節「響應式版面系統」）：
 * 不再把內容鎖在畫面中央的窄欄。改為一個 CSS Grid 的 app shell：
 *   - 寬螢幕（≥1024px）：左側常用城市側欄 + 右側主要內容區，兩者「同時可見」，
 *     點側欄城市即在右側切換，不需要來回進出兩個畫面。
 *   - 窄螢幕（<1024px）：折回原本的單欄堆疊流程（清單 ⇄ 詳細頁二選一顯示），
 *     PWA 的手機體驗完全不退步。是否顯示哪一區由 `data-view` 屬性搭配 media query 決定。
 *   - 版面已預留未來 AI 聊天面板的位置（grid area `chat`，見 ARCHITECTURE.md 第 9 節）：
 *     只要之後在 .app__body 內加入 <aside className="app__chat">，寬螢幕會自動變成三欄，
 *     不需要重寫版面（CSS 用 :has() 偵測）。本次不實作任何 AI 功能。
 *
 * 路由決策紀錄（v1.2，取代先前的 useState 切換）：
 * MVP 階段只有兩個畫面，當時用 useState 切換是合理的 KISS 選擇。但 v1.2 起需要
 * 「可分享的城市深層連結」（例如把墨爾本的預報網址直接傳給人、或加到手機主畫面），
 * 而 useState 的畫面切換沒有網址、不能加書籤、重新整理就回到清單頁、瀏覽器上一頁也會直接離開 App。
 * 引入 react-router 之後，側欄＋主內容的雙區版面也才有意義（網址即「目前選中的城市」）。
 * 搭配 vercel.json 的 SPA rewrite，直接輸入 /city/<id> 也能正確載入。
 */
export default function App() {
  const { effectiveTheme, preference, setThemePreference } = useTheme();
  const unit = useTemperatureUnit((s) => s.unit);
  const toggleUnit = useTemperatureUnit((s) => s.toggleUnit);
  const apiStatus = useApiStatusStore((s) => s.status);
  const checkApiStatus = useApiStatusStore((s) => s.checkStatus);

  const location = useLocation();
  const navigate = useNavigate();
  const cityMatch = useMatch('/city/:cityId');
  const selectedCityId = cityMatch?.params.cityId ? decodeURIComponent(cityMatch.params.cityId) : null;

  // 啟動時問一次伺服器「有沒有設定天氣 API Key」，用來決定是否顯示設定引導橫幅
  useEffect(() => {
    checkApiStatus();
  }, [checkApiStatus]);

  // 未知網址一律導回清單頁，不留白畫面
  if (location.pathname !== '/' && !cityMatch) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="app" data-view={selectedCityId ? 'detail' : 'list'}>
      <header className="app__header">
        <h1 className="app__title">WearCast 晴衣穿搭天氣</h1>
        <div className="app__actions">
          <button
            type="button"
            className="app__unit-toggle"
            onClick={toggleUnit}
            aria-label={`切換溫度單位，目前為${unit === 'C' ? '攝氏' : '華氏'}`}
          >
            °{unit}
          </button>
          <button
            type="button"
            className="app__theme-toggle"
            onClick={() =>
              setThemePreference(preference === 'dark' ? 'light' : preference === 'light' ? 'system' : 'dark')
            }
            aria-label="切換深色/淺色模式"
            title={`目前：${preference === 'system' ? '跟隨系統' : preference === 'dark' ? '深色' : '淺色'}`}
          >
            {effectiveTheme === 'dark' ? '🌙' : '☀️'}
          </button>
        </div>
      </header>

      {apiStatus === 'not-configured' && (
        <div className="app__api-banner" role="alert">
          尚未設定天氣 API Key：本機請在 <code>.env</code> 設定 <code>WEATHER_API_KEY</code>（注意
          <strong>沒有</strong> <code>VITE_</code> 前綴，金鑰只留在伺服器端）；部署到 Vercel 則在專案的
          Environment Variables 設定同名變數。詳見 README.md。
        </div>
      )}

      {apiStatus === 'unreachable' && (
        <div className="app__api-banner" role="alert">
          找不到天氣服務 <code>/api/weather</code>：請用 <code>npm run dev</code> 或 <code>vercel dev</code> 啟動，
          單純的靜態檔案伺服器無法提供這個端點（詳見 README.md）。
        </div>
      )}

      <div className="app__body">
        <aside className="app__sidebar" aria-label="常用城市清單">
          <CityListPage
            effectiveTheme={effectiveTheme}
            selectedCityId={selectedCityId}
            onSelectCity={(cityId) => navigate(`/city/${encodeURIComponent(cityId)}`)}
          />
        </aside>

        <main className="app__main">
          {selectedCityId ? (
            <CityDetailPage
              cityId={selectedCityId}
              effectiveTheme={effectiveTheme}
              onBack={() => navigate('/')}
            />
          ) : (
            <div className="app__empty">
              <p className="app__empty-title">選一個城市看看</p>
              <p className="app__empty-hint">
                從{/* 寬螢幕是左側側欄，窄螢幕是上方清單 */}
                <span className="app__empty-hint-wide">左側</span>
                <span className="app__empty-hint-narrow">上方</span>
                的清單挑一個城市，就會顯示完整的多日預報、詳細數據與今天的穿搭建議。
              </p>
            </div>
          )}
        </main>

        {/*
          未來的 AI 聊天面板預留位置（ARCHITECTURE.md 第 9 節）：
          在此加入 <aside className="app__chat"> 即可，寬螢幕版面會自動從兩欄變成三欄。
          本次不實作任何 AI 功能。
        */}
      </div>
    </div>
  );
}
