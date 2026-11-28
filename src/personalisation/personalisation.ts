/**
 * The personalisation engine's facade (handoff 4): records what the listener tells AURA and
 * turns it into a preference bias per Mode. No React, DOM or Web Audio: it is created with an
 * injected store and clock, and the bias is a pure fold over the stored event log at the
 * clock's time, so the same log and time always give the same bias.
 *
 * The fold is the evidence model (`model.ts`, ticket 03): weighted votes that decay, with
 * confidence from volume and agreement and a gentle carry-over between Modes.
 */
import type { ModeId, PreferenceBias, PreferenceDimension } from '../engine/index.ts';
import { biasFrom, modePreference, type ModePreference } from './model.ts';
import type { PersonalisationStore } from './store.ts';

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
  /** What the model concludes for a Mode now, per dimension: lean, confidence, evidence. */
  preference(mode: ModeId): Promise<ModePreference>;
}

export function createPersonalisation({ store, clock }: PersonalisationOptions): Personalisation {
  return {
    async recordFeedback(mode, dimension, direction) {
      await store.append({ type: 'directional', mode, dimension, direction, at: clock() });
    },
    async bias(mode) {
      return biasFrom(modePreference(await store.events(), mode, clock()));
    },
    async preference(mode) {
      return modePreference(await store.events(), mode, clock());
    },
  };
}
