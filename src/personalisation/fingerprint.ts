/**
 * Soundscape fingerprint (handoff 4, ticket 05): a compact record of what was audible at a
 * moment, taken from the engine's read-only state snapshot. Ratings (and later favourites and
 * anchors) store fingerprints, never engine internals, so they stay meaningful across engine
 * versions.
 */
import {
  PREFERENCE_DIMENSIONS,
  type EngineSnapshot,
  type ModeId,
  type PerDimension,
  type PreferenceDimension,
} from '../engine/index.ts';

export interface SoundscapeFingerprint {
  readonly mode: ModeId;
  readonly seed: number;
  /**
   * Where each preference dimension sat, −1 to +1: the applied macro (the listener's macro
   * leaned by the preference) relative to the designed centre, 0.5. 0 is the Mode as designed.
   */
  readonly position: PerDimension;
  /** Texture sources sounding and how much: each noise colour and event kind × its Layer. */
  readonly textures: Readonly<Record<string, number>>;
}

export function fingerprintOf(snapshot: EngineSnapshot): SoundscapeFingerprint {
  const position = {} as Record<PreferenceDimension, number>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    position[dimension] = (snapshot.appliedMacros[dimension] - 0.5) / 0.5;
  }
  const { noiseColours, events } = snapshot.soundscape.texture;
  const noise = snapshot.activity['organic-noise'];
  const texture = snapshot.activity['environmental-texture'];
  const textures: Record<string, number> = {};
  for (const [colour, weight] of Object.entries(noiseColours)) {
    if (weight * noise > 0) textures[colour] = weight * noise;
  }
  for (const [kind, weight] of Object.entries(events)) {
    if (weight * texture > 0) textures[kind] = weight * texture;
  }
  return { mode: snapshot.mode, seed: snapshot.seed, position, textures };
}
