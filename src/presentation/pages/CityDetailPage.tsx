import { useEffect } from 'react';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../application/stores/useWeatherStore';
import { ForecastList } from '../components/ForecastList';
import { OutfitSuggestionCard } from '../components/OutfitSuggestionCard';
import { WeatherIcon } from '../components/WeatherIcon';
import { formatTemperature } from '../../shared/temperature';
import { formatRelativeMinutes } from '../../shared/dateFormat';
import { conditionGradientClass } from '../weatherVisuals';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import type { EffectiveTheme } from '../hooks/useTheme';

interface CityDetailPageProps {
  cityId: string;
  effectiveTheme: EffectiveTheme;
  onBack: () => void;
}

/**
 * CityDetailPage：單一城市詳細預報頁（見 PRD.md 3.2、DESIGN.md 3.2）。
 */
export function CityDetailPage({ cityId, effectiveTheme, onBack }: CityDetailPageProps) {
  const city = useFavoriteCitiesStore((s) => s.cities.find((c) => c.id === cityId));
  const entry = useWeatherStore((s) => s.getEntry(cityId));
  const fetchWeather = useWeatherStore((s) => s.fetchWeather);
  const unit = useTemperatureUnit((s) => s.unit);

  // 直接開啟詳細頁（例如分享的深層連結、重新整理）時，清單頁可能還沒抓過這個城市的資料，
  // 因此本頁自己也要負責觸發一次載入，不能假設一定是從清單頁點進來的。
  useEffect(() => {
    if (city && entry.status === 'idle') {
      fetchWeather(city);
    }
    // 只在城市或載入狀態改變時重新檢查，避免每次 render 都重打 API
  }, [city, entry.status, fetchWeather]);

  if (!city) {
    return (
      <div className="city-detail-page">
        <button type="button" onClick={onBack}>
          ← 返回
        </button>
        <p>找不到這個城市</p>
      </div>
    );
  }

  const gradientClass =
    effectiveTheme === 'dark'
      ? 'gradient-night'
      : entry.forecast
        ? conditionGradientClass(entry.forecast.current.condition)
        : 'gradient-cloudy';

  return (
    <div className="city-detail-page">
      <button type="button" className="city-detail-page__back" onClick={onBack}>
        ← 返回城市清單
      </button>

      <div className="city-detail-page__content">
        <div className={`city-detail-page__header ${gradientClass}`}>
        <h2 className="city-detail-page__title">
          {city.nameZh} <span className="city-detail-page__name-en">{city.nameEn}</span>
        </h2>

        {entry.status === 'loading' && <p>載入中…</p>}
        {entry.status === 'error' && (
          <div className="city-detail-page__error">
            <p>{entry.error ?? '無法取得天氣資料'}</p>
            <button type="button" onClick={() => fetchWeather(city)}>
              重試
            </button>
          </div>
        )}

        {entry.forecast && (
          <>
            <div className="city-detail-page__current">
              <WeatherIcon condition={entry.forecast.current.condition} size={48} />
              <span className="city-detail-page__temp">
                {formatTemperature(entry.forecast.current.temperatureC, unit)}
              </span>
            </div>
            <p className="city-detail-page__desc">{entry.forecast.current.conditionText}</p>
            {entry.forecast.current.feelsLikeC !== undefined && (
              <p className="city-detail-page__feels-like">
                體感 {formatTemperature(entry.forecast.current.feelsLikeC, unit)}
              </p>
            )}
            {entry.status === 'stale' && (
              <p className="city-detail-page__stale">⚠️ 資料可能非最新{entry.error ? `（${entry.error}）` : ''}</p>
            )}
            <p className="city-detail-page__updated">{formatRelativeMinutes(entry.forecast.fetchedAt)}</p>
          </>
        )}
        </div>

        {entry.forecast && (
          <>
            <section className="city-detail-page__forecast" aria-label="多日預報">
              <ForecastList daily={entry.forecast.daily} />
            </section>

            {/* 寬螢幕時這一欄會移到右側，與預報並排；窄螢幕則接續往下堆疊 */}
            <aside className="city-detail-page__aside">
              <div className="city-detail-page__stats">
                {entry.forecast.current.humidity !== undefined && (
                  <div className="city-detail-page__stat">💧 濕度 {entry.forecast.current.humidity}%</div>
                )}
                {entry.forecast.current.windSpeedMs !== undefined && (
                  <div className="city-detail-page__stat">
                    🌬️ 風速 {Math.round(entry.forecast.current.windSpeedMs * 10) / 10} m/s
                  </div>
                )}
              </div>

              <OutfitSuggestionCard suggestion={entry.outfitSuggestion} />
            </aside>
          </>
        )}
      </div>
    </div>
  );
}
