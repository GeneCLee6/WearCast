import { useState } from 'react';
import './App.css';
import { CityListPage } from './presentation/pages/CityListPage';
import { CityDetailPage } from './presentation/pages/CityDetailPage';
import { useTheme } from './presentation/hooks/useTheme';
import { appConfig } from './config/env';

/**
 * App：頂層畫面切換（清單頁 / 詳細頁）。
 * 個人專案不引入 react-router 這類路由框架，僅用簡單的 state 切換兩個畫面即可（KISS，見 RULES.md 第 3 節）。
 */
export default function App() {
  const [selectedCityId, setSelectedCityId] = useState<string | null>(null);
  const { effectiveTheme, preference, setThemePreference } = useTheme();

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

      {!appConfig.isWeatherApiConfigured && (
        <div className="app__api-banner" role="alert">
          尚未設定天氣 API Key：請複製 <code>.env.example</code> 為 <code>.env</code>，並填入
          <code>VITE_WEATHER_API_KEY</code>（詳見 README.md）。在設定完成前，天氣資料無法顯示。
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
