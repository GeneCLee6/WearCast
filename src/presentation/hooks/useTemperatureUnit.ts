import { create } from 'zustand';
import { STORAGE_KEYS } from '../../shared/constants';
import type { TemperatureUnit } from '../../shared/temperature';

/**
 * useTemperatureUnit：攝氏 / 華氏顯示單位偏好（PRD.md 3.5 選配功能、第 7 節 v1.2）。
 *
 * 與 useTheme 一樣，這是純粹的「顯示偏好」，屬於 Presentation 層的關注點——
 * Domain 一律以攝氏儲存與運算（見 WeatherForecast 的 temperatureC 欄位命名），
 * 只有畫出來的那一刻才換算，換算函式集中在 shared/temperature.ts（DRY，見 RULES.md 第 2 節）。
 *
 * 用 zustand 而非 React state + props：溫度會出現在清單卡片、預報列表、詳細頁等多層元件中，
 * 一路 props 往下傳會讓每個元件都被迫認識這個偏好；用一個極小的 store 讓需要的元件自己讀即可。
 * 偏好持久化於 localStorage，key 集中定義在 shared/constants.ts。
 */

function readStoredUnit(): TemperatureUnit {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.temperatureUnit);
    if (raw === 'C' || raw === 'F') return raw;
  } catch {
    // localStorage 不可用時（例如隱私模式）忽略，回退為攝氏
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
      // 寫入失敗時忽略，僅影響本次 session 的偏好記憶
    }
  },
  toggleUnit: () => get().setUnit(get().unit === 'C' ? 'F' : 'C'),
}));
