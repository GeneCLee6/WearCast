import { useEffect } from 'react';
import { Navigate, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import './App.css';
import { CityListPage } from './presentation/pages/CityListPage';
import { CityDetailPage } from './presentation/pages/CityDetailPage';
import { useTheme } from './presentation/hooks/useTheme';
import { useTemperatureUnit } from './presentation/hooks/useTemperatureUnit';
import { useApiStatusStore } from './application/stores/useApiStatusStore';
import { strings } from './presentation/strings';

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
        <div className="app__brand">
          <span className="app__logo" aria-hidden="true">
            <img src="/favicon.svg" alt="" width={28} height={28} />
          </span>
          <span className="app__brand-text">
            <span className="app__title">{strings.app.title}</span>
            <span className="app__tagline">{strings.app.tagline}</span>
          </span>
        </div>

        <div className="app__actions">
          <button
            type="button"
            className="btn btn--icon app__unit-toggle"
            onClick={toggleUnit}
            aria-label={strings.app.unitToggleLabel(unit)}
          >
            <span className="temp">°{unit}</span>
          </button>
          <button
            type="button"
            className="btn btn--icon"
            onClick={() =>
              setThemePreference(preference === 'dark' ? 'light' : preference === 'light' ? 'system' : 'dark')
            }
            aria-label={strings.app.themeToggleLabel}
            title={strings.app.themeStatus(preference)}
          >
            {effectiveTheme === 'dark' ? (
              <Moon size={17} aria-hidden="true" />
            ) : (
              <Sun size={17} aria-hidden="true" />
            )}
          </button>
        </div>
      </header>

      {apiStatus === 'not-configured' && (
        <div className="app__banner" role="alert">
          {strings.banner.notConfigured}
        </div>
      )}

      {apiStatus === 'unreachable' && (
        <div className="app__banner" role="alert">
          {strings.banner.unreachable}
        </div>
      )}

      <div className="app__body">
        <aside className="app__sidebar" aria-label={strings.cityList.sectionLabel}>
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
              <p className="app__empty-title">{strings.detail.emptyTitle}</p>
              <p className="app__empty-hint app__empty-hint--wide">{strings.detail.emptyHintWide}</p>
              <p className="app__empty-hint app__empty-hint--narrow">{strings.detail.emptyHintNarrow}</p>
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
