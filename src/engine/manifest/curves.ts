/**
 * The crossfade curves the manifest player schedules (ported from the Python engine's
 * `_continuous`): an eased equal-power phase, squared where a sequential take continues on
 * identical audio. Exported so the curves are tested directly, not only through a render.
 */
import { SEGMENT_S, SEGMENT_XFADE_S } from './plan.ts';

/** How a slice fades in: at once, eased equal-power, or the same squared for a contiguous take. */
export type FadeIn = 'none' | 'equal-power' | 'squared';
/** How it fades out: eased equal-power, or squared. */
export type FadeOut = 'equal-power' | 'squared';

/** `_equal_power`: an eased phase, so a fade starts and ends with zero slope. */
export function equalPower(u: number, rising: boolean): number {
  const phase = ((Math.PI / 2) * (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, u))))) / 2;
  return rising ? Math.sin(phase) : Math.cos(phase);
}

/** A slice's envelope at `t` seconds into its segment (Python's `env` in `_continuous`). */
export function segmentEnvelope(t: number, fadeIn: FadeIn, fadeOut: FadeOut): number {
  let value = 1;
  if (fadeIn !== 'none' && t < SEGMENT_XFADE_S) {
    value *= equalPower(t / SEGMENT_XFADE_S, true) ** (fadeIn === 'squared' ? 2 : 1);
  }
  if (t >= SEGMENT_S) {
    value *=
      equalPower((t - SEGMENT_S) / SEGMENT_XFADE_S, false) ** (fadeOut === 'squared' ? 2 : 1);
  }
  return value;
}
