/**
 * Parameter definitions, clamping and smoothing.
 *
 * Every Parameter has a typed safe range and default. Values from outside the engine are
 * clamped into that range (never thrown on), and every change reaches the audio graph
 * through a `setTargetAtTime` ramp, so no change can click. See architecture §5.3.
 */

import type { Range } from '../range.ts';

/**
 * Unit of a Parameter's value, for display and documentation. `ratio` is a unitless 0–1
 * control; `level` is the 0–1 control mapped through the level taper.
 */
export type ParameterUnit = 'ratio' | 'level' | 'Hz' | 'dB' | 'cents' | 'seconds';

/** A Parameter's definition; `min`/`max` are its inclusive safe range. */
export interface ParameterDefinition extends Range {
  readonly unit: ParameterUnit;
  readonly default: number;
  /**
   * Seconds for a change to get ~95% of the way to its target (three time constants of
   * the exponential approach). Each Parameter picks its own: a level and a filter cutoff
   * don't want the same ramp.
   */
  readonly smoothingSeconds: number;
}

/** Clamp `value` into the definition's safe range. Returns null for NaN/±Infinity. */
export function clampToRange(range: Range, value: number): number | null {
  if (!Number.isFinite(value)) return null;
  return Math.min(range.max, Math.max(range.min, value));
}

/**
 * Glide `param` towards `target`, starting from wherever its automation is right now.
 * `setTargetAtTime` is interruption-safe: a new change arriving mid-ramp simply starts a
 * new approach from the current automated value, without reading `.value`.
 */
export function smoothTo(
  param: AudioParam,
  target: number,
  context: BaseAudioContext,
  smoothingSeconds: number,
): void {
  param.setTargetAtTime(target, context.currentTime, smoothingSeconds / 3);
}

/** Layer level: a 0–1 control, mapped through a perceptual taper before it becomes gain. */
export const LAYER_LEVEL: ParameterDefinition = {
  unit: 'level',
  min: 0,
  max: 1,
  default: 1,
  smoothingSeconds: 0.3,
};

/**
 * Cubic taper from level to linear gain: 0.5 ≈ -18 dB, 0.1 = -60 dB, 0 is true silence.
 * A linear-amplitude control would do almost nothing over most of its travel and then
 * rush at the top. A cubic rather than a pure dB curve because it reaches exact silence at
 * 0 (a dB curve needs a special case for -∞) and is close to the dB-linear taper of an
 * audio fader over the musically useful top half of its travel (architecture §5.3).
 */
export function levelToGain(level: number): number {
  return level ** 3;
}
