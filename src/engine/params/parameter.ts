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
 * control; `level` is the 0–1 control mapped through the level taper; `choice` is an index
 * into a list the Layer defines (a Style), applied rounded.
 */
export type ParameterUnit = 'ratio' | 'level' | 'Hz' | 'dB' | 'cents' | 'seconds' | 'choice';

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
  if (smoothingSeconds <= 0) {
    // At once: nothing is sounding (see the engine's setLayerLevel and setParameter).
    param.cancelScheduledValues(context.currentTime);
    param.setValueAtTime(target, context.currentTime);
    return;
  }
  param.setTargetAtTime(target, context.currentTime, smoothingSeconds / 3);
}

/**
 * After a glide to 0, the gain is set to exactly 0 this many time constants in (−61 dB by
 * then, so the final step is far below audibility): a muted Layer or send is true silence,
 * not an exponential that never arrives.
 */
const SILENCE_AFTER_TIME_CONSTANTS = 7;

/**
 * `smoothTo` for a gain that may go to 0: a glide to 0 ends in exact silence, and any pending
 * silence is cancelled by a newer change. Silent `smoothingSeconds × 7/3` after the call.
 */
export function smoothGainTo(
  param: AudioParam,
  target: number,
  context: BaseAudioContext,
  smoothingSeconds: number,
): void {
  const now = context.currentTime;
  if (smoothingSeconds <= 0) {
    param.cancelScheduledValues(now);
    param.setValueAtTime(target, now);
    return;
  }
  const timeConstant = smoothingSeconds / 3;
  // Drops a pending exact-zero step from an earlier glide to 0; the glide in progress (an
  // event that started before now) carries on until the new one takes over.
  param.cancelScheduledValues(now);
  param.setTargetAtTime(target, now, timeConstant);
  if (target === 0) param.setValueAtTime(0, now + SILENCE_AFTER_TIME_CONSTANTS * timeConstant);
}

/** Seconds after a glide to 0 starts that `smoothGainTo` reaches exact silence. */
export const silentAfter = (smoothingSeconds: number) =>
  (SILENCE_AFTER_TIME_CONSTANTS * smoothingSeconds) / 3;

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
