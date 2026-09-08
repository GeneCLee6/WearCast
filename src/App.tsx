import { useEffect, useState } from 'react';
import './App.css';
import { CityListPage } from './presentation/pages/CityListPage';
import { CityDetailPage } from './presentation/pages/CityDetailPage';
import { useTheme } from './presentation/hooks/useTheme';
import { useApiStatusStore } from './application/stores/useApiStatusStore';

/**
 * App：頂層畫面切換（清單頁 / 詳細頁）。
 * 個人專案不引入 react-router 這類路由框架，僅用簡單的 state 切換兩個畫面即可（KISS，見 RULES.md 第 3 節）。
 */
export default function App() {
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const { effectiveTheme, preference, setThemePreference } = useTheme();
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
        <button
          type="button"
          className="app__theme-toggle"
          onClick={() => setThemePreference(preference === 'dark' ? 'light' : preference === 'light' ? 'system' : 'dark')}
          aria-label="切換深色/淺色模式"
          title={`目前：${preference === 'system' ? '跟隨系統' : preference === 'dark' ? '深色' : '淺色'}`}
        >
          {effectiveTheme === 'dark' ? '🌙' : '☀️'}
        </button>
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
        {selectedCityId ? (
          <CityDetailPage
            cityId={selectedCityId}
            effectiveTheme={effectiveTheme}
            onBack={() => setSelectedCityId(null)}
          />
        ) : (
          <CityListPage effectiveTheme={effectiveTheme} onSelectCity={setSelectedCityId} />
        )}
      </main>
    </div>
  );
}
