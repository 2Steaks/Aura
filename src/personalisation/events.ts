/**
 * Personalisation events (handoff 4): the stored log the personal sound profile is folded
 * from. Events are the source of truth; everything else is derived. Each kind is added by the
 * ticket that needs it (ticket 01: directional feedback).
 */
import type { ModeId, PreferenceDimension } from '../engine/index.ts';

/** "Less" or "more" of a preference dimension, tapped by the listener. */
export interface DirectionalFeedback {
  readonly type: 'directional';
  readonly mode: ModeId;
  readonly dimension: PreferenceDimension;
  readonly direction: -1 | 1;
  /** Wall-clock time, ms since the epoch, from the injected clock. */
  readonly at: number;
}

export type PersonalisationEvent = DirectionalFeedback;

/** An event as stored: with the id the store gave it. */
export type StoredEvent = PersonalisationEvent & { readonly id: number };
