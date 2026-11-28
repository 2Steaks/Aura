/**
 * The evidence model (handoff 4, ticket 03): how stored signals become a preference. Every
 * number here is a named starting point, tuned by listening over real multi-day use; the
 * reasoning for each is in `docs/personalisation-model.md`.
 *
 * For one Mode and one dimension, each event in the log is a signed vote of weight `w`,
 * decayed by age: `w × 0.5^(age / HALF_LIFE)`. With `agree` the decayed votes for the
 * stronger side and `volume` all decayed votes:
 *
 * - `agreement = |for − against| / volume` (1 when every vote agrees, 0 when they cancel)
 * - `certainty = 1 − e^(−volume / EVIDENCE_SCALE)` (how much evidence there is)
 * - `confidence = agreement × certainty`
 * - `lean = sign × confidence × DIMENSION_CAP` (direction × confidence × cap)
 *
 * So one tap barely leans, a consistent pattern builds towards the cap without reaching it,
 * old votes fade, and contradiction lowers confidence instead of flipping the lean. A global
 * profile (every Mode's votes) adds `GLOBAL_CARRY × (1 − Mode's certainty)` of its lean, so
 * broad tendencies carry gently to Modes with little evidence of their own.
 */
import {
  PREFERENCE_DIMENSIONS,
  type ModeId,
  type PreferenceBias,
  type PreferenceDimension,
} from '../engine/index.ts';
import type { StoredEvent } from './events.ts';

/** Weight of one vote, by signal. Explicit directional feedback is the strongest signal. */
export const SIGNAL_WEIGHTS = {
  directional: 1,
} as const;

/** A vote's weight halves every three weeks of wall-clock time: tastes may change. */
export const HALF_LIFE_MS = 21 * 24 * 60 * 60 * 1000;

/**
 * Decayed vote volume at which certainty reaches 63% (1 − 1/e). Five consistent taps: one tap
 * is 18% certain, which the Mode's cap (a quarter of a macro's travel at most) makes a
 * barely audible nudge.
 */
export const EVIDENCE_SCALE = 5;

/** The most a learned lean may reach, per dimension, before the Mode's own cap. */
export const DIMENSION_CAP: Readonly<Record<PreferenceDimension, number>> = {
  intensity: 1,
  movement: 1,
  brightness: 1,
  density: 1,
};

/** How much a broad tendency across all Modes carries into a Mode with no evidence of its own. */
export const GLOBAL_CARRY = 0.3;

/** What the model concludes about one dimension. */
export interface DimensionPreference {
  /** −1 (less) to +1 (more): direction × confidence × cap, with the global carry-over. */
  readonly lean: number;
  /** 0–1: agreement × certainty, with the global carry-over. */
  readonly confidence: number;
  /** Decayed vote volume in this Mode (before carry-over). */
  readonly evidence: number;
}

export type ModePreference = Readonly<Record<PreferenceDimension, DimensionPreference>>;

interface Tally {
  readonly lean: number;
  readonly confidence: number;
  readonly certainty: number;
  readonly volume: number;
}

/** Decayed votes for one dimension, from `events` (already filtered), as of `now`. */
function tally(events: readonly StoredEvent[], dimension: PreferenceDimension, now: number): Tally {
  let up = 0;
  let down = 0;
  for (const event of events) {
    if (event.at > now || event.dimension !== dimension) continue;
    const weight = SIGNAL_WEIGHTS[event.type] * 0.5 ** ((now - event.at) / HALF_LIFE_MS);
    if (event.direction > 0) up += weight;
    else down += weight;
  }
  const volume = up + down;
  if (volume === 0) return { lean: 0, confidence: 0, certainty: 0, volume: 0 };
  const agreement = Math.abs(up - down) / volume;
  const certainty = 1 - Math.exp(-volume / EVIDENCE_SCALE);
  const confidence = agreement * certainty;
  return {
    lean: Math.sign(up - down) * confidence * DIMENSION_CAP[dimension],
    confidence,
    certainty,
    volume,
  };
}

/** The preference for `mode` as of `now`: a pure function of the log and the clock. */
export function modePreference(
  events: readonly StoredEvent[],
  mode: ModeId,
  now: number,
): ModePreference {
  const own = events.filter((event) => event.mode === mode);
  const result = {} as Record<PreferenceDimension, DimensionPreference>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    const local = tally(own, dimension, now);
    const global = tally(events, dimension, now);
    const carry = GLOBAL_CARRY * (1 - local.certainty);
    const cap = DIMENSION_CAP[dimension];
    result[dimension] = {
      lean: Math.max(-cap, Math.min(cap, local.lean + carry * global.lean)),
      confidence: Math.min(1, local.confidence + carry * global.confidence),
      evidence: local.volume,
    };
  }
  return result;
}

/** The engine's bias from a Mode's preference: the lean, and narrowing by confidence. */
export function biasFrom(preference: ModePreference): PreferenceBias {
  const lean = {} as Record<PreferenceDimension, number>;
  const narrowing = {} as Record<PreferenceDimension, number>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    lean[dimension] = preference[dimension].lean;
    narrowing[dimension] = preference[dimension].confidence;
  }
  return { lean, narrowing };
}
