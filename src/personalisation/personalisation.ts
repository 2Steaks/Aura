/**
 * The personalisation engine's facade (handoff 4): records what the listener tells AURA and
 * turns it into a preference bias per Mode. No React, DOM or Web Audio: it is created with an
 * injected store and clock, and the bias is a pure fold over the stored event log at the
 * clock's time, so the same log and time always give the same bias.
 *
 * Ticket 01 (tracer): directional feedback on any dimension, a simple bounded sum per Mode.
 * Ticket 03 replaces the fold with the evidence model (weights, confidence, decay,
 * contradiction, cross-Mode carry-over) behind the same facade.
 */
import {
  NEUTRAL_PREFERENCE,
  PREFERENCE_DIMENSIONS,
  type ModeId,
  type PreferenceBias,
  type PreferenceDimension,
} from '../engine/index.ts';
import type { StoredEvent } from './events.ts';
import type { PersonalisationStore } from './store.ts';

/**
 * Lean per directional tap, until the evidence model (ticket 03): five taps the same way
 * reach a full lean, which the engine scales by the Mode's own cap (a quarter of the macro's
 * travel in the neutral Soundscape).
 */
export const TRACER_LEAN_PER_TAP = 0.2;

export interface PersonalisationOptions {
  readonly store: PersonalisationStore;
  /** Wall-clock time, ms since the epoch. Injected so decay and sessions are testable. */
  readonly clock: () => number;
}

export interface Personalisation {
  /** The listener asked for less (−1) or more (+1) of a dimension in a Mode. */
  recordFeedback(mode: ModeId, dimension: PreferenceDimension, direction: -1 | 1): Promise<void>;
  /** The preference bias for a Mode now: all 0 for a new profile (the designed sound). */
  bias(mode: ModeId): Promise<PreferenceBias>;
}

export function createPersonalisation({ store, clock }: PersonalisationOptions): Personalisation {
  return {
    async recordFeedback(mode, dimension, direction) {
      await store.append({ type: 'directional', mode, dimension, direction, at: clock() });
    },
    async bias(mode) {
      return foldBias(await store.events(), mode, clock());
    },
  };
}

/**
 * The bias for `mode` from the log, as of `now` (events after `now` don't count yet). Until
 * the evidence model (ticket 03) gives a confidence, narrowing follows the strength of the
 * lean: a consistent preference also wanders less, and the engine keeps the exploration
 * floor whatever the narrowing.
 */
function foldBias(events: readonly StoredEvent[], mode: ModeId, now: number): PreferenceBias {
  const lean: Record<PreferenceDimension, number> = { ...NEUTRAL_PREFERENCE.lean };
  for (const event of events) {
    if (event.type !== 'directional' || event.mode !== mode || event.at > now) continue;
    lean[event.dimension] += event.direction * TRACER_LEAN_PER_TAP;
  }
  const narrowing: Record<PreferenceDimension, number> = { ...NEUTRAL_PREFERENCE.narrowing };
  for (const dimension of PREFERENCE_DIMENSIONS) {
    lean[dimension] = Math.min(1, Math.max(-1, lean[dimension]));
    narrowing[dimension] = Math.abs(lean[dimension]);
  }
  return { lean, narrowing };
}
