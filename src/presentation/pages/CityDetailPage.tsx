import { useEffect } from 'react';
import { AlertTriangle, ArrowLeft, RotateCw } from 'lucide-react';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { useWeatherStore } from '../../application/stores/useWeatherStore';
import { ForecastList } from '../components/ForecastList';
import { DayDetailPage } from './DayDetailPage';
import { HourlyStrip } from '../components/HourlyStrip';
import { HourlyTimeline } from '../components/HourlyTimeline';
import { useMediaQuery, WIDE_LAYOUT_QUERY } from '../hooks/useMediaQuery';
import { ConditionStats } from '../components/ConditionStats';
import { OutfitSuggestionCard } from '../components/OutfitSuggestionCard';
import { WeatherIcon } from '../components/WeatherIcon';
import { formatTemperature } from '../../shared/temperature';
import { formatRelativeMinutes } from '../../shared/dateFormat';
import { conditionGradientClass } from '../weatherVisuals';
import type { EffectiveTheme } from '../hooks/useTheme';
import { useTemperatureUnit } from '../hooks/useTemperatureUnit';
import { useLocale, useStrings } from '../hooks/useLocale';

interface CityDetailPageProps {
  cityId: string;
  effectiveTheme: EffectiveTheme;
  onBack: () => void;
  /** ISO date when the day drill-down is open; null shows the city view */
  selectedDate?: string | null;
  /** Open a day from the forecast list */
  onSelectDay?: (date: string) => void;
  /** Leave the day view and return to this city */
  onBackToCity?: () => void;
}

/**
 * CityDetailPage: the full forecast for one city (PRD.md 3.2, DESIGN.md 3.2).
 */
export function CityDetailPage({
  cityId,
  effectiveTheme,
  onBack,
  selectedDate = null,
  onSelectDay,
  onBackToCity,
}: CityDetailPageProps) {
  const strings = useStrings();
  const locale = useLocale((s) => s.locale);
  const city = useFavoriteCitiesStore((s) => s.cities.find((c) => c.id === cityId));
  const entry = useWeatherStore((s) => s.getEntry(cityId));
  const fetchWeather = useWeatherStore((s) => s.fetchWeather);
  const unit = useTemperatureUnit((s) => s.unit);
  // Wide screens draw the next 24 hours as a curve that fits the card; phones keep the swipeable strip
  const isWide = useMediaQuery(WIDE_LAYOUT_QUERY);

  // Opening this page directly - a shared deep link, or a reload - means the list page may never
  // have fetched this city, so the page triggers its own load rather than assuming it was reached
  // by tapping a card.
  useEffect(() => {
    if (city && entry.status === 'idle') {
      fetchWeather(city);
    }
    // Re-check only when the city or its status changes, so a render does not refetch
  }, [city, entry.status, fetchWeather]);

  if (!city) {
    return (
      <div className="detail">
        <button type="button" className="btn btn--ghost detail__back" onClick={onBack}>
          <ArrowLeft size={16} aria-hidden="true" />
          {strings.detail.back}
        </button>
        <p className="card__empty">{strings.detail.error}</p>
      </div>
    );
  }

  const gradientClass =
    effectiveTheme === 'dark'
      ? 'gradient-night'
      : entry.forecast
        ? conditionGradientClass(entry.forecast.current.condition)
        : 'gradient-cloudy';

  const isLoading = entry.status === 'loading' || entry.status === 'idle';
  const forecast = entry.forecast;

  // The day view reuses this page's already-loaded forecast rather than fetching again, which is why
  // it is rendered from here instead of being routed to independently.
  if (selectedDate && forecast) {
    return (
      <DayDetailPage
        city={city}
        forecast={forecast}
        date={selectedDate}
        onBack={onBackToCity ?? onBack}
      />
    );
  }

  return (
    <div className="detail" key={cityId}>
      <button type="button" className="btn btn--ghost detail__back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" />
        {strings.detail.back}
      </button>

      <div className="detail__grid">
        <section className={`detail__hero ${gradientClass}`}>
          <div className="detail__place">
            <h2 className="detail__city">{city.nameEn}</h2>
            <p className="detail__country">{city.countryEn}</p>
          </div>

          {isLoading && !forecast && (
            <div className="detail__hero-loading" aria-label={strings.detail.loading}>
              <span className="skeleton skeleton--hero-icon skeleton--on-weather" />
              <span className="skeleton skeleton--hero-temp skeleton--on-weather" />
            </div>
          )}

          {entry.status === 'error' && !forecast && (
            <div className="detail__error">
              <p>{strings.translate.errorDetail(entry.error, strings.detail.error)}</p>
              <button type="button" className="btn btn--on-weather" onClick={() => fetchWeather(city)}>
                <RotateCw size={15} aria-hidden="true" />
                {strings.detail.retry}
              </button>
            </div>
          )}

          {forecast && (
            <>
              <div className="detail__now">
                <WeatherIcon condition={forecast.current.condition} size={96} decorative />
                <span className="detail__temp temp">{formatTemperature(forecast.current.temperatureC, unit)}</span>
              </div>

              <p className="detail__condition">{strings.translate.conditionText(forecast.current.conditionText, forecast.current.condition)}</p>

              {forecast.current.feelsLikeC !== undefined && (
                <p className="detail__feels temp">
                  {strings.detail.feelsLike} {formatTemperature(forecast.current.feelsLikeC, unit)}
                </p>
              )}

              {entry.status === 'stale' && (
                <p className="detail__stale">
                  <AlertTriangle size={14} aria-hidden="true" />
                  {strings.detail.stale}
                  {entry.error ? ` — ${strings.translate.errorDetail(entry.error, strings.detail.error)}` : ''}
                </p>
              )}

              <p className="detail__updated">{formatRelativeMinutes(forecast.fetchedAt, undefined, locale)}</p>
            </>
          )}
        </section>

        {forecast && forecast.hourly.length > 0 && (
          <section className="card detail__hourly">
            <h3 className="card__title">{strings.today.hourly}</h3>
            {isWide && forecast.hourly.length >= 2 ? (
              <HourlyTimeline
                hourly={forecast.hourly}
                now={forecast.fetchedAt}
                utcOffsetSeconds={forecast.utcOffsetSeconds}
              />
            ) : (
              <HourlyStrip
                hourly={forecast.hourly}
                now={forecast.fetchedAt}
                utcOffsetSeconds={forecast.utcOffsetSeconds}
              />
            )}
          </section>
        )}

        {forecast && (
          <section className="card detail__forecast">
            <h3 className="card__title">{strings.forecast.title}</h3>
            <ForecastList daily={forecast.daily} onSelectDay={onSelectDay} />
          </section>
        )}
      </div>
    </div>
  );
}

/**
 * CityDetailAside: today's condition tiles and the outfit advice for one city.
 *
 * Rendered by the app shell into the right-hand rail rather than inside CityDetailPage, so on wide
 * screens it can share a column with the docked assistant (DESIGN.md 3.0). Below 1024px the rail
 * follows the main area in the single-column flow, so the phone order is unchanged: hero, hourly,
 * seven days, then conditions and outfit advice.
 */
/**
 * Outfit items shown in the desktop rail before "+N more". Fewer on short screens, and fewer again in
 * the narrow 1024px-class rail where each item wraps to two lines, so the assistant keeps its height.
 */
const OUTFIT_ITEMS_NARROW = 1;
const OUTFIT_ITEMS_WIDE = 2;
const OUTFIT_ITEMS_TALL = 4;
const TALL_LAYOUT_QUERY = '(min-height: 900px)';
const ROOMY_RAIL_QUERY = '(min-width: 1280px)';

export function CityDetailAside({ cityId }: { cityId: string }) {
  const strings = useStrings();
  const city = useFavoriteCitiesStore((s) => s.cities.find((c) => c.id === cityId));
  const entry = useWeatherStore((s) => s.getEntry(cityId));
  const isWide = useMediaQuery(WIDE_LAYOUT_QUERY);
  const isTall = useMediaQuery(TALL_LAYOUT_QUERY);
  const hasRoomyRail = useMediaQuery(ROOMY_RAIL_QUERY);
  if (!city) return null;

  const forecast = entry.forecast;
  const isLoading = entry.status === 'loading' || entry.status === 'idle';

  return (
    <div className="detail__aside" key={cityId}>
      {forecast && (
        <section className="card detail__conditions">
          <h3 className="card__title">{strings.today.conditions}</h3>
          <ConditionStats current={forecast.current} utcOffsetSeconds={forecast.utcOffsetSeconds} />
        </section>
      )}

      {/* On the fixed-height desktop shell the card shows the top items and a "+N more" dialog */}
      <OutfitSuggestionCard
        suggestion={entry.outfitSuggestion}
        loading={isLoading && !forecast}
        maxItems={
          isWide ? (isTall ? OUTFIT_ITEMS_TALL : hasRoomyRail ? OUTFIT_ITEMS_WIDE : OUTFIT_ITEMS_NARROW) : undefined
        }
      />
    </div>
  );
}
