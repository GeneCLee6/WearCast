import { useCallback, useEffect, useRef, useState } from 'react';
import { LocateFixed, Plus, Search, X } from 'lucide-react';
import type { City } from '../../domain/entities/City';
import { reverseGeocode, searchCities } from '../../data/adapters/OpenWeatherMapGeocoding';
import { createBrowserGeolocationProvider } from '../../data/adapters/BrowserGeolocationProvider';
import { useFavoriteCitiesStore } from '../../application/stores/useFavoriteCitiesStore';
import { isAtCityLimit } from '../../domain/usecases/ManageFavoriteCities';
import { useStrings } from '../hooks/useLocale';

/**
 * AddCityForm: the entry point for adding a city (PRD.md 3.1, DESIGN.md 3.1).
 * Writes only through the Application-layer store and never touches localStorage directly (SRP).
 *
 * Search behaviour - debounced live search, no button to press:
 *   - Results update as you type, but only SEARCH_DEBOUNCE_MS after typing stops, so one API call
 *     per keystroke never happens.
 *   - Clearing the field clears the results immediately, leaving no stale list taking up space.
 *   - Adding a city clears the query and the results: the task is done, so the panel collapses.
 *   - An incrementing requestId discards stale responses. Typing quickly means an earlier request
 *     can resolve after a later one, and without this guard the list would show results for the
 *     previous keystroke - the classic race condition.
 */

// Geolocation comes through the Domain-declared GeolocationProvider interface (DIP, RULES.md 1.5).
// One instance is enough, and navigator.geolocation stays fully encapsulated in the Data layer.
const geolocationProvider = createBrowserGeolocationProvider();

/** How long typing must pause before searching. Too short hammers the API, too long feels sluggish. */
const SEARCH_DEBOUNCE_MS = 350;

export function AddCityForm() {
  const strings = useStrings();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<City[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'locating' | 'error' | 'empty'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const addCity = useFavoriteCitiesStore((state) => state.addCity);
  // When the list is full the controls are disabled and CityListPage explains why. The domain still
  // refuses any add that gets through (a result already on screen, a slow geolocation), and that
  // refusal is shown here rather than swallowed.
  const isFull = useFavoriteCitiesStore((state) => isAtCityLimit(state.cities.length));

  /** Incremented per search. A response whose id is no longer current is discarded entirely. */
  const requestId = useRef(0);

  const clearSearch = useCallback(() => {
    requestId.current += 1; // Invalidate any response still in flight
    setQuery('');
    setResults([]);
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  const runSearch = useCallback(async (term: string) => {
    const id = (requestId.current += 1);
    setStatus('loading');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const found = await searchCities(term);
      if (requestId.current !== id) return; // A newer query exists, so this response is stale
      setResults(found);
      setStatus(found.length === 0 ? 'empty' : 'idle');
    } catch (err) {
      if (requestId.current !== id) return;
      setStatus('error');
      setErrorMessage(strings.translate.errorDetail(err instanceof Error ? err.message : null, strings.addCity.unknownSearchError));
    }
  }, [strings]);

  // Debounce: only search once the query has settled.
  // Clearing the field is handled in handleQueryChange rather than here, because a synchronous
  // setState inside an effect triggers an extra render pass - and oxlint's set-state-in-effect
  // rule flags it.
  useEffect(() => {
    const term = query.trim();
    if (!term) return;
    const timer = window.setTimeout(() => void runSearch(term), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, runSearch]);

  function handleQueryChange(value: string) {
    setQuery(value);
    // An empty (or whitespace-only) field clears the results immediately, without waiting for the
    // debounce, and invalidates any response still in flight
    if (!value.trim()) {
      requestId.current += 1;
      setResults([]);
      setStatus('idle');
      setErrorMessage(null);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    // Enter searches immediately, skipping the debounce
    e.preventDefault();
    const term = query.trim();
    if (term) void runSearch(term);
  }

  /**
   * "Use my current location": get coordinates, reverse-geocode them, add the city.
   * A denied permission, an unsupported device and a timeout each produce an explicit message -
   * never a stuck screen or a crash.
   */
  async function handleUseCurrentLocation() {
    setStatus('locating');
    setErrorMessage(null);
    setInfoMessage(null);
    try {
      const { latitude, longitude } = await geolocationProvider.getCurrentPosition();
      const city = await reverseGeocode(latitude, longitude);
      if (!city) {
        setStatus('error');
        setErrorMessage(strings.addCity.reverseLookupFailed);
        return;
      }
      const result = addCity(city);
      if (!result.ok) {
        setStatus('error');
        setErrorMessage(strings.cityList.limitReached(result.limit));
        return;
      }
      setStatus('idle');
      setInfoMessage(strings.addCity.addedFromLocation(city.nameEn));
    } catch (err) {
      setStatus('error');
      setErrorMessage(strings.translate.errorDetail(err instanceof Error ? err.message : null, strings.addCity.unknownLocationError));
    }
  }

  function handleAdd(city: City) {
    const result = addCity(city);
    if (!result.ok) {
      clearSearch();
      setStatus('error');
      setErrorMessage(strings.cityList.limitReached(result.limit));
      return;
    }
    // Collapse the whole panel once a city is added; the remaining results would only take up space
    clearSearch();
    setInfoMessage(strings.addCity.added(city.nameEn));
  }

  return (
    <div className="add-city">
      <form onSubmit={handleSubmit} className="add-city__row">
        <div className="add-city__field">
          <Search className="add-city__field-icon" size={16} aria-hidden="true" />
          <input
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={strings.addCity.searchPlaceholder}
            aria-label={strings.addCity.searchLabel}
            className="add-city__input"
            autoComplete="off"
            disabled={isFull}
            aria-describedby={isFull ? 'city-limit-note' : undefined}
          />
          {query && !isFull && (
            <button
              type="button"
              className="add-city__clear"
              onClick={clearSearch}
              aria-label={strings.addCity.clearSearch}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      <button
        type="button"
        className="btn btn--ghost add-city__locate"
        onClick={handleUseCurrentLocation}
        disabled={status === 'locating' || isFull}
        aria-describedby={isFull ? 'city-limit-note' : undefined}
      >
        <LocateFixed size={16} aria-hidden="true" />
        {status === 'locating' ? strings.addCity.locating : strings.addCity.useMyLocation}
      </button>

      {status === 'error' && errorMessage && <p className="add-city__message add-city__message--error">{errorMessage}</p>}
      {status === 'empty' && <p className="add-city__message">{strings.addCity.noResults}</p>}
      {infoMessage && <p className="add-city__message">{infoMessage}</p>}

      {results.length > 0 && !isFull && (
        <ul className="add-city__results">
          {results.map((city) => (
            <li key={city.id} className="add-city__result">
              <span className="add-city__result-name">
                {city.nameEn}
                <span className="add-city__result-country">{city.countryEn}</span>
              </span>
              <button type="button" className="btn btn--small" onClick={() => handleAdd(city)}>
                <Plus size={14} aria-hidden="true" />
                {strings.addCity.add}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
