import { describe, expect, it, vi } from 'vitest';
import { createBrowserGeolocationProvider } from '../../src/data/adapters/BrowserGeolocationProvider';

/**
 * Tests for the browser implementation of GeolocationProvider.
 * The point is that every failure mode becomes a message a user can act on, rather than a raw
 * browser error code being handed to the UI.
 */

function fakeGeolocation(behaviour: (success: PositionCallback, error: PositionErrorCallback) => void): Geolocation {
  return { getCurrentPosition: vi.fn(behaviour) } as unknown as Geolocation;
}

describe('createBrowserGeolocationProvider', () => {
  it('resolves with the coordinates on success', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((success) =>
        success({ coords: { latitude: 24.8138, longitude: 120.9675 } } as GeolocationPosition),
      ),
    );

    await expect(provider.getCurrentPosition()).resolves.toEqual({ latitude: 24.8138, longitude: 120.9675 });
  });

  it('explains how to fix a denied permission rather than surfacing the error code', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((_success, error) => error({ code: 1 } as GeolocationPositionError)),
    );

    await expect(provider.getCurrentPosition()).rejects.toThrow('Location permission was denied');
  });

  it('tells the user to check device location services when the position is unavailable', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((_success, error) => error({ code: 2 } as GeolocationPositionError)),
    );

    await expect(provider.getCurrentPosition()).rejects.toThrow('location is unavailable');
  });

  it('suggests retrying on timeout', async () => {
    const provider = createBrowserGeolocationProvider(
      fakeGeolocation((_success, error) => error({ code: 3 } as GeolocationPositionError)),
    );

    await expect(provider.getCurrentPosition()).rejects.toThrow('Locating timed out');
  });

  it('rejects rather than throwing when the environment has no geolocation support', async () => {
    const provider = createBrowserGeolocationProvider(undefined);
    await expect(provider.getCurrentPosition()).rejects.toThrow('does not support geolocation');
  });
});
