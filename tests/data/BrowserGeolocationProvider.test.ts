import { describe, expect, it, vi } from 'vitest';
import { createBrowserGeolocationProvider } from '../../src/data/adapters/BrowserGeolocationProvider';

/**
 * GeolocationProvider 的瀏覽器實作測試。
 * 重點在「各種失敗情境都要轉成使用者看得懂的訊息」，而不是把瀏覽器錯誤碼直接丟給 UI。
 */

function fakeGeolocation(behaviour: (success: PositionCallback, error: PositionErrorCallback) => void): Geolocation {
  return { getCurrentPosition: vi.fn(behaviour) } as unknown as Geolocation;
}

describe('createBrowserGeolocationProvider', () => {
  it('成功時回傳經緯度', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((success) =>
        success({ coords: { latitude: 24.8138, longitude: 120.9675 } } as GeolocationPosition),
      ),
    );

    await expect(provider.getCurrentPosition()).resolves.toEqual({ latitude: 24.8138, longitude: 120.9675 });
  });

  it('使用者拒絕授權時，回傳可直接顯示給使用者的中文訊息', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((_success, error) => error({ code: 1 } as GeolocationPositionError)),
    );

    await expect(provider.getCurrentPosition()).rejects.toThrow('已拒絕定位權限');
  });

  it('位置不可用時提示檢查裝置定位功能', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((_success, error) => error({ code: 2 } as GeolocationPositionError)),
    );

    await expect(provider.getCurrentPosition()).rejects.toThrow('無法取得位置資訊');
  });

  it('逾時時提示重試', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((_success, error) => error({ code: 3 } as GeolocationPositionError)),
    );

    await expect(provider.getCurrentPosition()).rejects.toThrow('定位逾時');
  });

  it('環境不支援 geolocation 時 reject 而非拋出未捕捉的例外', async () => {
    const provider = createBrowserGeolocationProvider(undefined);
    await expect(provider.getCurrentPosition()).rejects.toThrow('不支援定位功能');
  });
});
