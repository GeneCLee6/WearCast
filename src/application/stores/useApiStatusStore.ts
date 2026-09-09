import { create } from 'zustand';
import { fetchWeatherProxyStatus } from '../../data/adapters/weatherProxyClient';
import { appConfig } from '../../config/env';

/**
 * useApiStatusStore：「伺服器端到底有沒有設定天氣 API Key」的 Application 層狀態。
 *
 * 為什麼需要它：金鑰改由伺服器端保管之後，前端在建置期已經無從得知金鑰是否存在
 * （這正是安全性修正的目的）。因此改成執行期問一次 /api/weather?op=status，
 * 回應只有布林值，不含任何金鑰內容。
 *
 * 用途只有一個：決定要不要顯示「尚未設定 API Key」的設定引導橫幅。
 * 天氣資料本身的失敗處理仍走原本的降級流程（見 ARCHITECTURE.md 第 6 節），不依賴這個 store。
 */

export type ApiStatus =
  /** 還沒問過 */
  | 'unknown'
  /** 伺服器已設定金鑰 */
  | 'configured'
  /** 伺服器沒有設定金鑰，需顯示設定引導 */
  | 'not-configured'
  /** 問不到（例如用 vite preview 直接開 dist、或代理未部署） */
  | 'unreachable';

interface ApiStatusState {
  status: ApiStatus;
  checkStatus: () => Promise<void>;
}

export const useApiStatusStore = create<ApiStatusState>((set, get) => ({
  status: 'unknown',
  checkStatus: async () => {
    // 開發用假資料模式下不需要真的金鑰，直接視為已設定
    if (appConfig.useMockWeather) {
      set({ status: 'configured' });
      return;
    }
    if (get().status !== 'unknown') return;

    try {
      const result = await fetchWeatherProxyStatus();
      const configured = result.providers?.[appConfig.weatherProvider] ?? result.configured;
      set({ status: configured ? 'configured' : 'not-configured' });
    } catch {
      set({ status: 'unreachable' });
    }
  },
}));
