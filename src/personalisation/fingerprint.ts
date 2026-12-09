/**
 * Soundscape fingerprint (handoff 4, ticket 05): a compact record of what was audible at a
 * moment, taken from the engine's read-only state snapshot. Ratings (and later favourites and
 * anchors) store fingerprints, never engine internals, so they stay meaningful across engine
 * versions.
 */
import {
  PREFERENCE_DIMENSIONS,
  TEXTURE_SOURCES,
  type EngineSnapshot,
  type ModeId,
  type PerDimension,
  type PreferenceDimension,
  type TextureSource,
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
  readonly textures: Partial<Readonly<Record<TextureSource, number>>>;
}

export function fingerprintOf(snapshot: EngineSnapshot): SoundscapeFingerprint {
  const position = {} as Record<PreferenceDimension, number>;
  for (const dimension of PREFERENCE_DIMENSIONS) {
    position[dimension] = (snapshot.appliedMacros[dimension] - 0.5) / 0.5;
  }
  const { noiseColours, events } = snapshot.soundscape.texture;
  const noise = snapshot.activity['organic-noise'];
  const texture = snapshot.activity['environmental-texture'];
  // The snapshot's two texture tables are this vocabulary; a level is kept only where heard.
  const levels: Record<TextureSource, number> = {
    pink: noiseColours.pink * noise,
    brown: noiseColours.brown * noise,
    air: noiseColours.air * noise,
    glint: events.glint * texture,
    grain: events.grain * texture,
    resonance: events.resonance * texture,
  };
  const textures: Partial<Record<TextureSource, number>> = {};
  for (const source of TEXTURE_SOURCES) {
    const level = levels[source];
    if (level > 0) textures[source] = level;
  }
  return { mode: snapshot.mode, seed: snapshot.seed, position, textures };
}
