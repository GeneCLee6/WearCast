import { useEffect } from 'react';
import { Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import './App.css';
import { CityListPage } from './presentation/pages/CityListPage';
import { CityDetailPage } from './presentation/pages/CityDetailPage';
import { useTheme, type EffectiveTheme } from './presentation/hooks/useTheme';
import { useTemperatureUnit } from './presentation/hooks/useTemperatureUnit';
import { useApiStatusStore } from './application/stores/useApiStatusStore';

/**
 * App：頂層畫面與路由。
 *
 * 路由決策紀錄（v1.2，取代先前的 useState 切換）：
 * MVP 階段只有兩個畫面，當時用 useState 切換是合理的 KISS 選擇。但 v1.2 起需要
 * 「可分享的城市深層連結」（例如把墨爾本的預報網址直接傳給人、或加到手機主畫面），
 * 而 useState 的畫面切換沒有網址、不能加書籤、重新整理就回到清單頁、瀏覽器上一頁也會直接離開 App。
 * 這是 react-router 唯一能解決的問題，因此引入它是「為了已知且實際的需求」而不是預先設計
 * （呼應 RULES.md 第 3 節：抽象要剛好夠用）。搭配 vercel.json 的 SPA rewrite，
 * 直接輸入 /city/<id> 也能正確載入。
 */
export default function App() {
  const { effectiveTheme, preference, setThemePreference } = useTheme();
  const unit = useTemperatureUnit((s) => s.unit);
  const toggleUnit = useTemperatureUnit((s) => s.toggleUnit);
  const apiStatus = useApiStatusStore((s) => s.status);
  const checkApiStatus = useApiStatusStore((s) => s.checkStatus);

  // 啟動時問一次伺服器「有沒有設定天氣 API Key」，用來決定是否顯示設定引導橫幅
  useEffect(() => {
    checkApiStatus();
  }, [checkApiStatus]);

  return (
    <div className="app">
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

      <main className="app__main">
        <Routes>
          <Route path="/" element={<CityListRoute effectiveTheme={effectiveTheme} />} />
          <Route path="/city/:cityId" element={<CityDetailRoute effectiveTheme={effectiveTheme} />} />
          {/* 未知網址一律導回清單頁，不留白畫面 */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

/**
 * 路由與畫面之間的薄接線層：把網址參數轉成頁面元件的 props。
 * 讓 CityListPage / CityDetailPage 維持「只吃 props」的單純元件，不必自己認識 router
 * （測試時也就不需要包一層 Router）。
 */
function CityListRoute({ effectiveTheme }: { effectiveTheme: EffectiveTheme }) {
  const navigate = useNavigate();
  return (
    <CityListPage
      effectiveTheme={effectiveTheme}
      onSelectCity={(cityId) => navigate(`/city/${encodeURIComponent(cityId)}`)}
    />
  );
}

function CityDetailRoute({ effectiveTheme }: { effectiveTheme: EffectiveTheme }) {
  const { cityId } = useParams<{ cityId: string }>();
  const navigate = useNavigate();

  if (!cityId) return <Navigate to="/" replace />;

  return (
    <CityDetailPage
      cityId={decodeURIComponent(cityId)}
      effectiveTheme={effectiveTheme}
      onBack={() => navigate('/')}
    />
  );
}
