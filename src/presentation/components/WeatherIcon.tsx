import type { WeatherCondition } from '../../domain/entities/WeatherForecast';
import { CONDITION_ICON } from '../weatherVisuals';
import { useStrings } from '../hooks/useLocale';

interface WeatherIconProps {
  condition: WeatherCondition;
  size?: number;
  /** Custom alternative text; falls back to the condition's own description */
  label?: string;
  /** Set when the icon is decorative because adjacent text already says the same thing, so screen
      readers skip it */
  decorative?: boolean;
}

/**
 * The weather condition icon. A pure presentation component with no logic (SRP, RULES.md 1.1).
 *
 * weatherVisuals.ts is the only place in the project mapping a Domain WeatherCondition to an actual
 * image, so swapping the whole icon set later means editing that one table - Domain and every other
 * component are unaffected.
 */
export function WeatherIcon({ condition, size = 40, label, decorative = false }: WeatherIconProps) {
  const strings = useStrings();
  return (
    <img
      className="weather-icon"
      src={CONDITION_ICON[condition]}
      width={size}
      height={size}
      alt={decorative ? '' : (label ?? strings.translate.conditionLabel[condition])}
      aria-hidden={decorative || undefined}
      draggable={false}
      loading="lazy"
      decoding="async"
    />
  );
}
