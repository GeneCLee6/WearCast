import type { WeatherCondition } from '../../domain/entities/WeatherForecast';
import { CONDITION_EMOJI } from '../weatherVisuals';

interface WeatherIconProps {
  condition: WeatherCondition;
  size?: number;
  label?: string;
}

/** 天氣狀況圖示（emoji），純呈現元件，不含任何判斷邏輯（見 RULES.md 1.1 SRP）。 */
export function WeatherIcon({ condition, size = 28, label }: WeatherIconProps) {
  return (
    <span
      role="img"
      aria-label={label ?? condition}
      style={{ fontSize: size, lineHeight: 1 }}
    >
      {CONDITION_EMOJI[condition]}
    </span>
  );
}
