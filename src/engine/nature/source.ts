/**
 * What every Nature source shares (ADR 0021). A source is built as a Bloom (layers/bloom.ts):
 * it fades in when it starts, fades out and releases itself when it stops, and a start during
 * a fade-out reverses it. While a Bloom lives, the control clock asks it to `schedule` its
 * automation (gusts, rolls) up to a horizon a few seconds ahead.
 */
import type { BloomGraph, BloomShell } from '../layers/bloom.ts';
import type { RandomSource } from '../random/random-source.ts';

export interface NatureControls {
  /** Schedule automation up to context time `until`. Called on every control-clock tick. */
  schedule(until: number): void;
}

export type NatureSourceBuilder = (
  context: BaseAudioContext,
  random: RandomSource,
  shell: BloomShell,
  /** Whether the engine's AudioWorklet modules are loaded on this context. */
  worklets: boolean,
) => BloomGraph<NatureControls>;

/** A 32-bit seed for a noise or rain generator, drawn from `random`. */
export const seedFrom = (random: RandomSource) => Math.floor(random.next() * 2 ** 32) >>> 0;

/**
 * Glide `param` so that it arrives near `value` by `arriveAt`, starting at `from`: an
 * exponential approach whose time constant is a third of the way, so it is 95% there on time
 * and never has a corner. Interruption-safe and anchor-free, like `smoothTo`.
 */
export function glideTo(param: AudioParam, value: number, from: number, arriveAt: number): void {
  param.setTargetAtTime(value, from, Math.max(0.005, (arriveAt - from) / 3));
}
