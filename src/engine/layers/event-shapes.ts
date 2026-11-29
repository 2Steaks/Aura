/**
 * Shapes shared by the Layers made of short-lived events (the texture and the pulse): the
 * click-free envelope every event rises and falls on, and octave placement into a register.
 */
import type { Range } from '../range.ts';

/** The decay falls to this level (−60 dB) before its last step to exact silence. */
const DECAY_FLOOR = 1e-3;
/** Envelope curve resolution: points in the attack and in the decay. */
const ATTACK_POINTS = 32;
const DECAY_POINTS = 96;

/** An octave placement of `toneHz` inside `register`, chosen by `draw` ∈ [0, 1). */
export function placeInRegister(toneHz: number, register: Range, draw: number): number {
  let lowest = toneHz;
  while (lowest / 2 >= register.min) lowest /= 2;
  while (lowest < register.min) lowest *= 2;
  const options: number[] = [];
  for (let f = lowest; f <= register.max; f *= 2) options.push(f);
  return options[Math.floor(draw * options.length)] ?? lowest;
}

/**
 * The event's whole envelope on `param`: a raised-cosine rise to `peak` over `attack` (no slope
 * step at the start), then an exponential fall to −60 dB over `decay` ending in exact silence.
 * Returns the end time.
 */
export function scheduleEnvelope(
  param: AudioParam,
  at: number,
  attack: number,
  decay: number,
  peak: number,
): number {
  const rise = Float32Array.from(
    { length: ATTACK_POINTS },
    (_, i) => (peak * (1 - Math.cos((Math.PI * i) / (ATTACK_POINTS - 1)))) / 2,
  );
  const fall = Float32Array.from({ length: DECAY_POINTS }, (_, i) =>
    i === DECAY_POINTS - 1 ? 0 : peak * DECAY_FLOOR ** (i / (DECAY_POINTS - 2)),
  );
  param.setValueAtTime(0, at);
  param.setValueCurveAtTime(rise, at, attack);
  param.setValueCurveAtTime(fall, at + attack, decay);
  return at + attack + decay;
}
