/**
 * Personalisation events and session records (handoff 4): the stored log the personal sound
 * profile is folded from. Events and sessions are the source of truth; everything else is
 * derived. Each kind is added by the ticket that needs it.
 */
import type { ModeId, PerDimension, PreferenceDimension, TextureSource } from '../engine/index.ts';
import type { SoundscapeFingerprint } from './fingerprint.ts';

interface EventBase {
  readonly mode: ModeId;
  /** Wall-clock time, ms since the epoch, from the injected clock. */
  readonly at: number;
  /** The session it happened in, if any: deleting the session deletes the event. */
  readonly sessionId?: string;
}

/** "Less" or "more" of a preference dimension, tapped by the listener (ticket 01). */
export interface DirectionalFeedback extends EventBase {
  readonly type: 'directional';
  readonly dimension: PreferenceDimension;
  readonly direction: -1 | 1;
}

/** The listener chose a Mode (ticket 04). History only: choosing a Mode is not a vote. */
export interface ModeSelected extends EventBase {
  readonly type: 'mode-selected';
}

/**
 * The listener moved a preference macro during playback (ticket 05): an implicit vote on that
 * dimension, in the direction they moved it.
 */
export interface ControlAdjustment extends EventBase {
  readonly type: 'adjustment';
  readonly dimension: PreferenceDimension;
  readonly direction: -1 | 1;
}

/** Like or dislike of what was playing (ticket 05), with what was audible then. */
export interface Rating extends EventBase {
  readonly type: 'rating';
  readonly liked: boolean;
  readonly fingerprint: SoundscapeFingerprint;
}

/** The listener found a texture distracting in a Mode (ticket 06): a vote against it. */
export interface TextureDistracting extends EventBase {
  readonly type: 'texture-distracting';
  readonly texture: TextureSource;
}

/** The listener banned (or unbanned) a texture in a Mode (ticket 06). The latest one stands. */
export interface TextureBan extends EventBase {
  readonly type: 'texture-ban';
  readonly texture: TextureSource;
  readonly banned: boolean;
}

/** Cancel what has been learned for one dimension in a Mode, up to now (ticket 08). */
export interface UndoBias extends EventBase {
  readonly type: 'undo';
  readonly dimension: PreferenceDimension;
}

/** Lock (freeze) or unlock a dimension's learned bias in a Mode (ticket 08). */
export interface LockDimension extends EventBase {
  readonly type: 'lock';
  readonly dimension: PreferenceDimension;
  readonly locked: boolean;
}

export type PersonalisationEvent =
  | DirectionalFeedback
  | ModeSelected
  | ControlAdjustment
  | Rating
  | TextureDistracting
  | TextureBan
  | UndoBias
  | LockDimension;

/** An event as stored: with the id the store gave it. */
export type StoredEvent = PersonalisationEvent & { readonly id: number };

/**
 * How a session ended (ticket 04). Only `user-stop` can count against a soundscape: a sleep
 * timer, an interruption (a call, the system suspending audio) or a closed tab says nothing
 * about whether the listener liked what they heard.
 */
export type SessionEndReason = 'user-stop' | 'sleep-timer' | 'interruption' | 'unexpected';

export const SESSION_END_REASONS: readonly SessionEndReason[] = [
  'user-stop',
  'sleep-timer',
  'interruption',
  'unexpected',
];

/** One listening session: written when it starts, completed when it ends. */
export interface SessionRecord {
  readonly id: string;
  readonly mode: ModeId;
  readonly startedAt: number;
  /** The preference lean in force when it started: what the listener heard. */
  readonly lean: PerDimension;
  readonly endedAt?: number;
  readonly endReason?: SessionEndReason;
  /**
   * False when the session is not learned from (ticket 09): learning was off when it began, or
   * the listener chose "don't learn from this session". Its events and its own votes never
   * count. Absent means learned from.
   */
  readonly learn?: boolean;
  /** The Preset playing when it started (handoff 5: to resume it), or null; absent before. */
  readonly preset?: string | null;
  /**
   * The last time the app confirmed it was still playing (a checkpoint every 30 s while playing, and on hiding), so a
   * session left open by a closed tab is recovered with its real length.
   */
  readonly lastSeenAt?: number;
  /** What was audible when it ended, so it can be rated afterwards (handoff 5). */
  readonly fingerprint?: SoundscapeFingerprint;
}

/** The listener's learning controls (ticket 09). */
export interface PersonalisationSettings {
  /** Off: new signals are not recorded (sessions still are, unlearned); the bias still applies. */
  readonly learning: boolean;
  /** Off: the designed sound plays (a neutral bias), and the profile is kept. */
  readonly applied: boolean;
  /**
   * How strongly the profile shapes the sound (handoff 5), `INFLUENCE.min` to 1: it scales the
   * learned lean, narrowing and texture weights (a ban stays a ban). Absent in older data: 1.
   */
  readonly strength?: number;
}

export const DEFAULT_SETTINGS: PersonalisationSettings = {
  learning: true,
  applied: true,
  strength: 1,
};

/** The range of the influence strength: even the gentlest keeps a quarter of what's learned. */
export const INFLUENCE = { min: 0.25, max: 1 } as const;
