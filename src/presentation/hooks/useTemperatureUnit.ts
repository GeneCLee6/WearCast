import { create } from 'zustand';
import { STORAGE_KEYS } from '../../shared/constants';
import type { TemperatureUnit } from '../../shared/temperature';

/**
 * useTemperatureUnit: the Celsius/Fahrenheit display preference (PRD.md 3.5, and v1.2 in section 7).
 *
 * Like useTheme this is purely a display preference and therefore a Presentation concern. The
 * Domain stores and computes in Celsius throughout - hence field names like temperatureC - and
 * conversion happens only at render time, through shared/temperature.ts (DRY, RULES.md 2).
 *
 * Zustand rather than state plus props: temperatures appear in city cards, the forecast list and
 * the detail page, so threading the preference down would force every intermediate component to
 * know about it. A tiny store lets the components that care read it directly.
 * The preference is persisted to localStorage under a key defined in shared/constants.ts.
 */

function readStoredUnit(): TemperatureUnit {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.temperatureUnit);
    if (raw === 'C' || raw === 'F') return raw;
  } catch {
    // Ignore an unavailable localStorage (private browsing, for instance) and fall back to Celsius
  }
  return 'C';
}

interface TemperatureUnitState {
  unit: TemperatureUnit;
  setUnit: (unit: TemperatureUnit) => void;
  toggleUnit: () => void;
}

export const useTemperatureUnit = create<TemperatureUnitState>((set, get) => ({
  unit: readStoredUnit(),
  setUnit: (unit) => {
    set({ unit });
    try {
      window.localStorage.setItem(STORAGE_KEYS.temperatureUnit, unit);
    } catch {
      // Ignore write failures; the only consequence is that the preference lasts this session
    }
  },
  toggleUnit: () => get().setUnit(get().unit === 'C' ? 'F' : 'C'),
}));
