import type { GeolocationProvider } from '../../domain/interfaces/GeolocationProvider';

/**
 * BrowserGeolocationProvider：以瀏覽器的 navigator.geolocation 實作 Domain 的 GeolocationProvider 介面。
 *
 * 依 ISP（見 RULES.md 1.4）它與 WeatherApiClient 完全分離——天氣 Adapter 不需要被迫實作定位。
 * 依 DIP，上層只依賴 GeolocationProvider 介面，因此測試時可以直接換成假的實作。
 *
 * 錯誤處理原則：所有失敗情境都轉成「使用者看得懂的中文訊息」再 reject，
 * 呼叫端只要顯示 error.message 即可，不需要自己解讀瀏覽器的錯誤碼。
 */

const TIMEOUT_MS = 10_000;

/** 對應 GeolocationPositionError 的錯誤碼（避免直接依賴瀏覽器常數，測試較好寫） */
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const TIMEOUT = 3;

function describeError(code: number): string {
  switch (code) {
    case PERMISSION_DENIED:
      return '已拒絕定位權限，請在瀏覽器的網站設定中允許位置存取後再試';
    case POSITION_UNAVAILABLE:
      return '目前無法取得位置資訊，請確認裝置的定位功能已開啟';
    case TIMEOUT:
      return '定位逾時，請移動到訊號較好的地方後再試';
    default:
      return '取得目前位置時發生未知錯誤';
  }
}

export function createBrowserGeolocationProvider(
  geolocation: Geolocation | undefined = typeof navigator === 'undefined' ? undefined : navigator.geolocation,
): GeolocationProvider {
  return {
    getCurrentPosition() {
      return new Promise((resolve, reject) => {
        if (!geolocation) {
          reject(new Error('這個瀏覽器不支援定位功能'));
          return;
        }

        geolocation.getCurrentPosition(
          (position) =>
            resolve({ latitude: position.coords.latitude, longitude: position.coords.longitude }),
          (error) => reject(new Error(describeError(error.code))),
          { enableHighAccuracy: false, timeout: TIMEOUT_MS, maximumAge: 5 * 60 * 1000 },
        );
      });
    },
  };
}
