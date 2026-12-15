import { useEffect } from 'react';
import { Navigate, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import './App.css';
import { CityListPage } from './presentation/pages/CityListPage';
import { CityDetailAside, CityDetailPage } from './presentation/pages/CityDetailPage';
import { useTheme } from './presentation/hooks/useTheme';
import { useTemperatureUnit } from './presentation/hooks/useTemperatureUnit';
import { useApiStatusStore } from './application/stores/useApiStatusStore';
import { ChatPanel } from './presentation/components/ChatPanel';
import { useLocale, useStrings } from './presentation/hooks/useLocale';

/**
 * App: the full-page app shell and the routing.
 *
 * Layout decision (DESIGN.md section 3.0, the responsive layout system):
 *   - Wide screens (>=1024px): a fixed-height app shell exactly one viewport tall. The page itself
 *     never scrolls; three columns fill the screen - saved cities, the weather, and a rail holding
 *     today's conditions, the outfit advice and the docked assistant. Only the city list, the
 *     assistant transcript and (on short screens) the seven-day list scroll, each inside its own box.
 *   - Narrow screens (<1024px): fold back to the original single-column flow, showing either the
 *     list or the detail view. The PWA phone experience does not regress. Which region shows is
 *     driven by the `data-view` attribute plus media queries, and the assistant opens as a
 *     full-screen sheet from a fixed launcher.
 *
 * Routing decision record (v1.2, replacing the earlier useState switch):
 * with only two screens in the MVP, switching on useState was a reasonable KISS choice. From v1.2
 * the product needs shareable per-city deep links - sending someone the Melbourne forecast URL, or
 * adding it to a phone home screen - and a useState switch has no URL: nothing to bookmark, a reload
 * drops back to the list, and the browser back button leaves the app entirely.
 * react-router also gives the sidebar-plus-main layout its meaning: the URL *is* the selected city.
 * With the SPA rewrite in vercel.json, entering /city/<id> directly loads correctly too.
 */
export default function App() {
  const strings = useStrings();
  const toggleLocale = useLocale((s) => s.toggleLocale);
  const { effectiveTheme, preference, setThemePreference } = useTheme();
  const unit = useTemperatureUnit((s) => s.unit);
  const toggleUnit = useTemperatureUnit((s) => s.toggleUnit);
  const apiStatus = useApiStatusStore((s) => s.status);
  const checkApiStatus = useApiStatusStore((s) => s.checkStatus);

  const location = useLocation();
  const navigate = useNavigate();
  const cityMatch = useMatch('/city/:cityId');
  const dayMatch = useMatch('/city/:cityId/day/:date');
  const activeCityParam = dayMatch?.params.cityId ?? cityMatch?.params.cityId;
  const selectedCityId = activeCityParam ? decodeURIComponent(activeCityParam) : null;
  const selectedDate = dayMatch?.params.date ?? null;

  // Ask the server once at startup whether a weather API key is configured, which decides whether
  // the setup banner is shown
  useEffect(() => {
    checkApiStatus();
  }, [checkApiStatus]);

  // Unknown URLs fall back to the list rather than a blank screen
  if (location.pathname !== '/' && !cityMatch && !dayMatch) {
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
            className="btn btn--icon app__lang-toggle"
            onClick={toggleLocale}
            aria-label={strings.app.languageToggleLabel}
            title={strings.app.languageToggleLabel}
          >
            {strings.app.languageToggle}
          </button>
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
              selectedDate={selectedDate}
              onSelectDay={(date) => navigate(`/city/${encodeURIComponent(selectedCityId)}/day/${date}`)}
              onBackToCity={() => navigate(`/city/${encodeURIComponent(selectedCityId)}`)}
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
          The right-hand rail (DESIGN.md 3.0): today's conditions and the outfit advice on top, the
          assistant docked beneath them. Below 1024px the rail simply follows the main area, so the
          phone flow keeps its order, and the assistant turns into a launcher plus full-screen sheet.
          The day view has no aside: on wide screens the assistant takes the whole rail there.
        */}
        <div className="app__rail">
          {selectedCityId && !selectedDate && <CityDetailAside cityId={selectedCityId} />}
          <ChatPanel activeCityId={selectedCityId} />
        </div>
      </div>
    </div>
  );
}
