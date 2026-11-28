/**
 * Favourites and anchors (handoff 4, ticket 07).
 *
 * A favourite keeps the fingerprint of what was playing and the state that made it: Mode,
 * Preset, Seed, the listener's macros and the preference bias. Replaying it puts that state
 * back through the engine facade (the Seed at the engine's creation), so it starts exactly as
 * saved and then evolves naturally. Saving a favourite is a positive signal.
 *
 * Anchors are fingerprints the listener has rated highly: a like or favourite whose nearby
 * likes and favourites (in the space of dimension positions) add up to `ANCHOR_THRESHOLD`.
 * A session occasionally starts by visiting one: its lean is pulled part of the way towards
 * the anchor, never past the caps, and the narrowing (so the exploration floor) is untouched.
 * Visits are drawn from the session's own id, so the same history gives the same visits.
 */
import {
  PREFERENCE_DIMENSIONS,
  type Engine,
  type LayerId,
  type ParameterId,
  type MacroValues,
  type ModeId,
  type PerDimension,
  type PreferenceBias,
  type PreferenceDimension,
} from '../engine/index.ts';
import type { StoredEvent } from './events.ts';
import type { SoundscapeFingerprint } from './fingerprint.ts';

export interface Favourite {
  readonly id: string;
  readonly savedAt: number;
  readonly mode: ModeId;
  /** The Preset that was playing, if any. */
  readonly preset: string | null;
  readonly fingerprint: SoundscapeFingerprint;
  /** The listener's own macros when it was saved. */
  readonly macros: MacroValues;
  /** The preference bias when it was saved. */
  readonly bias: PreferenceBias;
  /** False when saved with learning off (ticket 09): kept, but not a signal. Absent: a signal. */
  readonly signal?: boolean;
  /** The listener's name for it (handoff 5); absent before, when the interface names it. */
  readonly name?: string;
  /**
   * The listener's own advanced settings when saved (handoff 5): only the Layer levels and
   * Parameters they changed, so the Preset's Scenes still move the rest.
   */
  readonly overrides?: FavouriteOverrides;
}

export interface FavouriteOverrides {
  readonly layerLevels: Readonly<Partial<Record<LayerId, number>>>;
  readonly parameters: Readonly<Partial<Record<ParameterId, number>>>;
}

/** What the listener adds when saving: a name, and their advanced overrides. */
export interface FavouriteDetails {
  readonly name?: string;
  readonly overrides?: FavouriteOverrides;
}

/** Longest name kept, characters. */
export const FAVOURITE_NAME_LENGTH = 60;

/** A name as kept: trimmed, single-spaced, at most `FAVOURITE_NAME_LENGTH`; empty is none. */
export function cleanName(name: string): string | undefined {
  const clean = name.replace(/\s+/g, ' ').trim().slice(0, FAVOURITE_NAME_LENGTH);
  return clean === '' ? undefined : clean;
}

/** Fingerprints this close (Euclidean, in dimension positions −1…1) count as the same state. */
export const ANCHOR_RADIUS = 0.3;
/**
 * Support a fingerprint needs to become an anchor: a favourite counts 2, a like nearby 1, a
 * dislike nearby −1. So a favourite liked once more, or three likes of much the same state.
 */
export const ANCHOR_THRESHOLD = 3;
/** Anchors kept per Mode: the best supported, never two within `ANCHOR_RADIUS`. */
export const MAX_ANCHORS = 3;
/** About one session in this many begins by visiting an anchor. */
export const ANCHOR_VISIT_EVERY = 4;
/** How far a visit pulls the lean towards the anchor's position. */
export const ANCHOR_PULL = 0.5;

export interface Anchor {
  readonly position: PerDimension;
  /** Likes and favourites behind it, net of dislikes. */
  readonly support: number;
}

const distance = (a: PerDimension, b: PerDimension) =>
  Math.sqrt(PREFERENCE_DIMENSIONS.reduce((sum, d) => sum + (a[d] - b[d]) ** 2, 0));

/** The anchors for `mode`, best supported first. */
export function anchorsFor(
  events: readonly StoredEvent[],
  favourites: readonly Favourite[],
  mode: ModeId,
): Anchor[] {
  const marks: { position: PerDimension; weight: number; candidate: boolean }[] = [];
  for (const event of events) {
    if (event.type !== 'rating' || event.mode !== mode) continue;
    marks.push({
      position: event.fingerprint.position,
      weight: event.liked ? 1 : -1,
      candidate: event.liked,
    });
  }
  for (const favourite of favourites) {
    if (favourite.mode !== mode) continue;
    marks.push({ position: favourite.fingerprint.position, weight: 2, candidate: true });
  }
  const scored = marks
    .filter(({ candidate }) => candidate)
    .map(({ position }) => ({
      position,
      support: marks
        .filter((other) => distance(other.position, position) <= ANCHOR_RADIUS)
        .reduce((sum, other) => sum + other.weight, 0),
    }))
    .filter(({ support }) => support >= ANCHOR_THRESHOLD)
    .sort((a, b) => b.support - a.support);
  const anchors: Anchor[] = [];
  for (const each of scored) {
    if (anchors.length >= MAX_ANCHORS) break;
    if (anchors.some((kept) => distance(kept.position, each.position) <= ANCHOR_RADIUS)) continue;
    anchors.push(each);
  }
  return anchors;
}

/** A small, stable hash of a string, for drawing visits from session ids. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/**
 * The anchor a session visits, if any: about one session in `ANCHOR_VISIT_EVERY`, chosen from
 * the session's id, so the same history always gives the same visits.
 */
export function visitFor(sessionId: string, anchors: readonly Anchor[]): Anchor | null {
  if (anchors.length === 0) return null;
  const draw = hash(sessionId);
  if (draw % ANCHOR_VISIT_EVERY !== 0) return null;
  return anchors[Math.floor(draw / ANCHOR_VISIT_EVERY) % anchors.length] ?? null;
}

/**
 * `bias` with its lean pulled `ANCHOR_PULL` of the way towards `anchor`. A position of ±0.5
 * (the neutral cap's quarter of a macro) maps to a full lean; the result stays within −1…1,
 * and the narrowing and texture weights are unchanged.
 */
export function visit(bias: PreferenceBias, anchor: Anchor): PreferenceBias {
  const lean = {} as Record<PreferenceDimension, number>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    const target = Math.max(-1, Math.min(1, anchor.position[dimension] / 0.5));
    const pulled = bias.lean[dimension] + ANCHOR_PULL * (target - bias.lean[dimension]);
    lean[dimension] = Math.max(-1, Math.min(1, pulled));
  }
  return { ...bias, lean };
}

/**
 * Replay a favourite through the engine facade: its Mode (and Preset), the listener's macros
 * and the saved bias. The engine must have been created with the favourite's Seed
 * (`favourite.fingerprint.seed`): the Seed belongs to the engine's creation.
 */
export function applyFavourite(engine: Engine, favourite: Favourite): void {
  if (favourite.preset === null) engine.setMode(favourite.mode);
  else engine.setMode(favourite.mode, favourite.preset);
  for (const [id, value] of Object.entries(favourite.macros)) {
    engine.setMacro(id as keyof MacroValues, value);
  }
  for (const [layer, level] of Object.entries(favourite.overrides?.layerLevels ?? {})) {
    engine.setLayerLevel(layer as LayerId, level);
  }
  for (const [id, value] of Object.entries(favourite.overrides?.parameters ?? {})) {
    engine.setParameter(id as ParameterId, value);
  }
  engine.setPreferenceBias(favourite.bias);
}
