import type { GeolocationProvider } from '../../domain/interfaces/GeolocationProvider';

/**
 * BrowserGeolocationProvider: implements the Domain GeolocationProvider interface using the
 * browser's navigator.geolocation.
 *
 * Per ISP (RULES.md 1.4) it is entirely separate from WeatherApiClient, so a weather adapter is
 * never forced to implement location lookup. Per DIP, callers depend only on the interface, which
 * makes substituting a fake in tests trivial.
 *
 * Error policy: every failure is translated into a message a user can act on before rejecting, so
 * callers simply display error.message and never have to interpret browser error codes themselves.
 */

const TIMEOUT_MS = 10_000;

/** GeolocationPositionError codes, mirrored here rather than referencing browser constants, which
    keeps the tests simpler */
const PERMISSION_DENIED = 1;
const POSITION_UNAVAILABLE = 2;
const TIMEOUT = 3;

function describeError(code: number): string {
  switch (code) {
    case PERMISSION_DENIED:
      return 'Location permission was denied. Allow location access in your browser site settings and try again.';
    case POSITION_UNAVAILABLE:
      return 'Your location is unavailable right now. Check that location services are enabled on this device.';
    case TIMEOUT:
      return 'Locating timed out. Move somewhere with a better signal and try again.';
    default:
      return 'An unknown error occurred while getting your location.';
  }
}

export function createBrowserGeolocationProvider(
  geolocation: Geolocation | undefined = typeof navigator === 'undefined' ? undefined : navigator.geolocation,
): GeolocationProvider {
  return {
    getCurrentPosition() {
      return new Promise((resolve, reject) => {
        if (!geolocation) {
          reject(new Error('This browser does not support geolocation.'));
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
