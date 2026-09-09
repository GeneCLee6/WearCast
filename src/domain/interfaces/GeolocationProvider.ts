/**
 * GeolocationProvider: the abstraction for location lookup.
 * Kept separate from WeatherApiClient per ISP, so an adapter that only fetches weather is never
 * forced to implement location methods.
 * Implemented by BrowserGeolocationProvider in the Data layer and used by the "use my current
 * location" flow in AddCityForm.
 */
export interface GeolocationProvider {
  /** Get the device's current coordinates. Rejects when permission is denied or unsupported. */
  getCurrentPosition(): Promise<{ latitude: number; longitude: number }>;
}
