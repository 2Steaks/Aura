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
  TEXTURE_SOURCES,
  TEXTURE_WEIGHT,
  type ModeId,
  type PreferenceBias,
  type PreferenceDimension,
  type TextureSource,
} from '../engine/index.ts';
import type { SessionRecord, StoredEvent } from './events.ts';
import type { Favourite } from './favourites.ts';
import type { SoundscapeFingerprint } from './fingerprint.ts';

/**
 * Weight of one vote, by signal. Explicit directional feedback is the strongest, then a manual
 * control adjustment, then a like or dislike (which says "this", not which part of it); a session's
 * length is the weakest (a forgotten tab, a phone call), and a short abandoned session weaker
 * still than a long completed one.
 */
export const SIGNAL_WEIGHTS = {
  directional: 1,
  /** "This texture is distracting": as explicit as a directional tap. */
  textureDistracting: 1,
  adjustment: 0.6,
  rating: 0.4,
  /** Saving a favourite: a like that is kept, just weaker than a rating per vote. */
  favourite: 0.3,
  longSession: 0.3,
  shortSession: 0.15,
} as const;

/** A session at least this long, ended by the listener or the sleep timer, mildly confirms what played. */
export const LONG_SESSION_MS = 20 * 60 * 1000;
/** A session the listener stopped within this weakly counts against what played. */
export const SHORT_SESSION_MS = 2 * 60 * 1000;
/**
 * A session votes only on dimensions that were leaned at least this much when it started: a
 * session of the designed sound has no direction to confirm or reject.
 */
export const SESSION_LEAN_THRESHOLD = 0.1;

/**
 * A rating votes on a dimension only where the fingerprint sat at least this far from the
 * designed centre: a like of the Mode as designed says nothing about which way to lean.
 */
export const RATING_POSITION_THRESHOLD = 0.1;

/** One signed, weighted vote on one dimension in one Mode, at a time. */
/** Where a vote came from, for the profile view's evidence summary. */
export type VoteSource = 'directional' | 'adjustment' | 'rating' | 'favourite' | 'session';

export interface Vote {
  readonly source: VoteSource;
  /**
   * Position in the event log (the event's id) for votes from events, 0 for sessions and
   * favourites: orders votes against an undo or a lock recorded in the same millisecond.
   */
  readonly order: number;
  readonly mode: ModeId;
  readonly dimension: PreferenceDimension;
  readonly direction: -1 | 1;
  readonly weight: number;
  readonly at: number;
}

/**
 * Every vote in the log. Directional feedback and control adjustments vote on their dimension;
 * a rating votes along its fingerprint (see above). A session votes on each
 * dimension that was leaned when it started: a long session ended by the listener or the
 * sleep timer confirms the lean, a short one the listener stopped weakly opposes it, and any
 * other ending (the sleep timer early, an interruption, a closed tab) never counts.
 */
export function votesFrom(
  events: readonly StoredEvent[],
  sessions: readonly SessionRecord[],
  favourites: readonly Favourite[] = [],
): Vote[] {
  const votes: Vote[] = [];
  /** Votes towards (like) or away from (dislike) where each dimension sat. */
  const alongFingerprint = (
    source: 'rating' | 'favourite',
    fingerprint: SoundscapeFingerprint,
    liked: boolean,
    weight: number,
    at: number,
    order: number,
  ) => {
    for (const dimension of PREFERENCE_DIMENSIONS) {
      const position = fingerprint.position[dimension];
      if (Math.abs(position) < RATING_POSITION_THRESHOLD) continue;
      const towards = Math.sign(position) as -1 | 1;
      votes.push({
        source,
        order,
        mode: fingerprint.mode,
        dimension,
        direction: liked ? towards : (-towards as -1 | 1),
        weight: weight * Math.min(1, Math.abs(position)),
        at,
      });
    }
  };
  for (const favourite of favourites) {
    alongFingerprint(
      'favourite',
      favourite.fingerprint,
      true,
      SIGNAL_WEIGHTS.favourite,
      favourite.savedAt,
      0,
    );
  }
  for (const event of events) {
    if (event.type === 'directional' || event.type === 'adjustment') {
      const { mode, dimension, direction, at } = event;
      const source = event.type;
      votes.push({
        source,
        order: event.id,
        mode,
        dimension,
        direction,
        weight: SIGNAL_WEIGHTS[source],
        at,
      });
    } else if (event.type === 'rating') {
      // Towards where each dimension sat for a like, away from it for a dislike, in
      // proportion to how far from the designed centre it was.
      alongFingerprint(
        'rating',
        event.fingerprint,
        event.liked,
        SIGNAL_WEIGHTS.rating,
        event.at,
        event.id,
      );
    }
  }
  for (const session of sessions) {
    const { endedAt, endReason } = session;
    if (endedAt === undefined) continue;
    const length = endedAt - session.startedAt;
    const long =
      length >= LONG_SESSION_MS && (endReason === 'user-stop' || endReason === 'sleep-timer');
    const short = length < SHORT_SESSION_MS && endReason === 'user-stop';
    if (!long && !short) continue;
    for (const dimension of PREFERENCE_DIMENSIONS) {
      const lean = session.lean[dimension];
      if (Math.abs(lean) < SESSION_LEAN_THRESHOLD) continue;
      const confirms = Math.sign(lean) as -1 | 1;
      votes.push({
        source: 'session',
        order: 0,
        mode: session.mode,
        dimension,
        direction: long ? confirms : (-confirms as -1 | 1),
        weight: long ? SIGNAL_WEIGHTS.longSession : SIGNAL_WEIGHTS.shortSession,
        at: endedAt,
      });
    }
  }
  return votes;
}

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

/** Decayed votes for one dimension, from `votes` (already filtered), as of `now`. */
function tally(votes: readonly Vote[], dimension: PreferenceDimension, now: number): Tally {
  let up = 0;
  let down = 0;
  for (const vote of votes) {
    if (vote.at > now || vote.dimension !== dimension) continue;
    const weight = vote.weight * 0.5 ** ((now - vote.at) / HALF_LIFE_MS);
    if (vote.direction > 0) up += weight;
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
/**
 * The listener's corrections to one Mode's dimension (ticket 08): an undo cancels every vote
 * up to its time (including the carry-over from other Modes); a lock freezes the dimension at
 * its value when locked, and votes recorded while locked are ignored, also after unlocking.
 */
/** A moment in the log: its time, and its position among events of the same time. */
export interface LogMoment {
  readonly at: number;
  readonly order: number;
}

export interface DimensionOverrides {
  /** Votes at or before this moment don't count. */
  readonly undoneUntil: LogMoment | null;
  /** Periods whose votes don't count: after `from`, up to `to`. */
  readonly ignored: readonly { readonly from: LogMoment; readonly to: LogMoment }[];
  /** While locked: the moment it was locked, at which the value is frozen. */
  readonly lockedAt: LogMoment | null;
}

const NO_OVERRIDES: DimensionOverrides = { undoneUntil: null, ignored: [], lockedAt: null };

/** Whether a vote comes after a moment in the log. */
const after = (vote: Vote, moment: LogMoment) =>
  vote.at > moment.at || (vote.at === moment.at && vote.order > moment.order);

/** Undo and lock overrides per dimension for `mode`, from the events up to `now`. */
export function overridesFor(
  events: readonly StoredEvent[],
  mode: ModeId,
  now: number,
): Readonly<Record<PreferenceDimension, DimensionOverrides>> {
  const result = {} as Record<PreferenceDimension, DimensionOverrides>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    let undoneUntil: LogMoment | null = null;
    const ignored: { from: LogMoment; to: LogMoment }[] = [];
    let lockedAt: LogMoment | null = null;
    for (const event of events) {
      if (event.mode !== mode || event.at > now) continue;
      const moment = { at: event.at, order: event.id };
      if (event.type === 'undo' && event.dimension === dimension) {
        undoneUntil = moment;
      } else if (event.type === 'lock' && event.dimension === dimension) {
        if (event.locked && lockedAt === null) lockedAt = moment;
        else if (!event.locked && lockedAt !== null) {
          ignored.push({ from: lockedAt, to: moment });
          lockedAt = null;
        }
      }
    }
    result[dimension] = { undoneUntil, ignored, lockedAt };
  }
  return result;
}

/** Whether a vote still counts under a dimension's overrides. */
export function counts(vote: Vote, overrides: DimensionOverrides): boolean {
  if (overrides.undoneUntil && !after(vote, overrides.undoneUntil)) return false;
  if (overrides.lockedAt && after(vote, overrides.lockedAt)) return false;
  return !overrides.ignored.some(({ from, to }) => after(vote, from) && !after(vote, to));
}

export function modePreference(
  votes: readonly Vote[],
  mode: ModeId,
  now: number,
  overrides: Partial<Readonly<Record<PreferenceDimension, DimensionOverrides>>> = {},
): ModePreference {
  const result = {} as Record<PreferenceDimension, DimensionPreference>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    const rules = overrides[dimension] ?? NO_OVERRIDES;
    const counted = votes.filter((vote) => counts(vote, rules));
    // A locked dimension holds the value it had when locked: no new votes, no further decay.
    const at = rules.lockedAt?.at ?? now;
    const local = tally(
      counted.filter((vote) => vote.mode === mode),
      dimension,
      at,
    );
    const global = tally(counted, dimension, at);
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

/** What the model concludes about one texture source in one Mode (ticket 06). */
export interface TexturePreference {
  /** The weight multiplier: 1 as designed, within `TEXTURE_WEIGHT`, 0 only when banned. */
  readonly weight: number;
  readonly banned: boolean;
  /** Decayed votes about this texture in this Mode. */
  readonly evidence: number;
}

export type ModeTexturePreference = Readonly<Record<TextureSource, TexturePreference>>;

/**
 * Per texture source in `mode`, as of `now`: "distracting" votes against it (weight 1); a
 * rating votes for (like) or against (dislike) each texture its fingerprint heard, by level
 * (× `SIGNAL_WEIGHTS.rating`). The lean (agreement × certainty, as for the dimensions) moves
 * the weight towards the floor or the ceiling. A ban, the latest ban or unban event standing,
 * overrides with 0; unbanning returns to the learned weight.
 */
export function texturePreference(
  events: readonly StoredEvent[],
  mode: ModeId,
  now: number,
  favourites: readonly Favourite[] = [],
): ModeTexturePreference {
  const up: Record<string, number> = {};
  const down: Record<string, number> = {};
  const banned: Record<string, boolean> = {};
  const add = (into: Record<string, number>, texture: string, weight: number, at: number) => {
    into[texture] = (into[texture] ?? 0) + weight * 0.5 ** ((now - at) / HALF_LIFE_MS);
  };
  for (const favourite of favourites) {
    if (favourite.mode !== mode || favourite.savedAt > now) continue;
    for (const [texture, level] of Object.entries(favourite.fingerprint.textures)) {
      add(up, texture, SIGNAL_WEIGHTS.favourite * Math.min(1, level), favourite.savedAt);
    }
  }
  for (const event of events) {
    if (event.mode !== mode || event.at > now) continue;
    if (event.type === 'texture-distracting') {
      add(down, event.texture, SIGNAL_WEIGHTS.textureDistracting, event.at);
    } else if (event.type === 'texture-ban') {
      banned[event.texture] = event.banned;
    } else if (event.type === 'rating') {
      for (const [texture, level] of Object.entries(event.fingerprint.textures)) {
        add(event.liked ? up : down, texture, SIGNAL_WEIGHTS.rating * Math.min(1, level), event.at);
      }
    }
  }
  const result = {} as Record<TextureSource, TexturePreference>;
  for (const texture of TEXTURE_SOURCES) {
    const [u, d] = [up[texture] ?? 0, down[texture] ?? 0];
    const volume = u + d;
    const lean = volume === 0 ? 0 : ((u - d) / volume) * (1 - Math.exp(-volume / EVIDENCE_SCALE));
    const learned =
      lean >= 0 ? 1 + lean * (TEXTURE_WEIGHT.ceiling - 1) : 1 + lean * (1 - TEXTURE_WEIGHT.floor);
    const isBanned = banned[texture] === true;
    result[texture] = { weight: isBanned ? 0 : learned, banned: isBanned, evidence: volume };
  }
  return result;
}

/**
 * The engine's bias from a Mode's preference: the lean, narrowing by confidence, and the
 * texture weights that differ from the design.
 */
export function biasFrom(
  preference: ModePreference,
  textures?: ModeTexturePreference,
): PreferenceBias {
  const lean = {} as Record<PreferenceDimension, number>;
  const narrowing = {} as Record<PreferenceDimension, number>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    lean[dimension] = preference[dimension].lean;
    narrowing[dimension] = preference[dimension].confidence;
  }
  const weights: Partial<Record<TextureSource, number>> = {};
  for (const texture of TEXTURE_SOURCES) {
    const weight = textures?.[texture].weight ?? 1;
    if (weight !== 1) weights[texture] = weight;
  }
  return Object.keys(weights).length > 0
    ? { lean, narrowing, textures: weights }
    : { lean, narrowing };
}
