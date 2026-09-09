import type { WeatherCondition } from '../../domain/entities/WeatherForecast';
import { CONDITION_ICON, CONDITION_LABEL } from '../weatherVisuals';

interface WeatherIconProps {
  condition: WeatherCondition;
  size?: number;
  /** 自訂替代文字；省略時使用天氣狀況的英文描述 */
  label?: string;
  /** 純裝飾用（旁邊已經有文字說明同樣資訊）時設為 true，讀螢幕軟體會略過 */
  decorative?: boolean;
}

/**
 * 天氣狀況圖示。純呈現元件，不含任何判斷邏輯（見 RULES.md 1.1 SRP）。
 *
 * 全專案唯一把 Domain 的 WeatherCondition 對應到實際圖檔的地方就是 weatherVisuals.ts，
 * 因此日後要換整套圖示，只需要改那一張對照表，Domain 與其他元件都不受影響。
 */
export function WeatherIcon({ condition, size = 40, label, decorative = false }: WeatherIconProps) {
  return (
    <img
      className="weather-icon"
      src={CONDITION_ICON[condition]}
      width={size}
      height={size}
      alt={decorative ? '' : (label ?? CONDITION_LABEL[condition])}
      aria-hidden={decorative || undefined}
      draggable={false}
      loading="lazy"
      decoding="async"
    />
  );
}
