/** Precise values for the advanced panel, in the units the engine defines. */
import type { ParameterUnit } from '../../engine/index.ts';

/** A level through the engine's cubic taper, in dB: 0.5 reads −18.1 dB, 0 reads "off". */
export function levelDb(level: number): string {
  if (level <= 0) return 'off';
  const db = 60 * Math.log10(level);
  return `${db <= -0.05 ? '−' : ''}${Math.abs(db).toFixed(1)} dB`;
}

export function formatValue(value: number, unit: ParameterUnit): string {
  switch (unit) {
    case 'level':
      return levelDb(value);
    case 'Hz':
      return value >= 1000 ? `${(value / 1000).toFixed(2)} kHz` : `${Math.round(value)} Hz`;
    case 'dB':
      return `${value.toFixed(1)} dB`;
    case 'cents':
      return `${Math.round(value)} ¢`;
    case 'seconds':
      return `${value.toFixed(1)} s`;
    case 'ratio':
      return `${Math.round(value * 100)}%`;
    case 'choice':
      return `${Math.round(value) + 1}`;
  }
}
