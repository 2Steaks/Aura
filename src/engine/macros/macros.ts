/**
 * Macros (spec: audio engine, ticket 08): six high-level controls a listener can shape the
 * whole soundscape with, without synth knowledge. Each is 0–1 with 0.5 neutral (exactly what
 * the Soundscape designs), and each maps onto many internal values:
 *
 * | Macro        | What it moves                                                           |
 * | ------------ | ----------------------------------------------------------------------- |
 * | `intensity`  | Layer gains (pads, noise, texture fully; foundation, drone at 60%), plus a little density and brightness: fuller, not just louder |
 * | `brightness` | Every Layer's brightness Parameter, by an offset                       |
 * | `movement`   | The depth of every modulation route (the shared sources' output), by a factor |
 * | `density`    | The director's chord density and the texture event rate                 |
 * | `space`      | Everything sent to the reverb and delay                                 |
 * | `texture`    | The balance of noise and texture events against the tonal Layers        |
 *
 * How far each reaches is Soundscape data (`soundscape.macros`), so a Mode narrows its macros
 * to its own character. Macros never write Layer levels or Parameters: they act on top of
 * them (gains after the Layer level, an offset composed when a Parameter is applied, the
 * modulation sources' depth), so whatever else sets those (a listener, the conductor) is
 * never fought.
 *
 * Movement deliberately leaves the Layers' own movement Parameters alone: in the tonal Layers
 * that Parameter also sets the pairs' beat rate, and lowering it slows the beating into deep,
 * minute-long swells (and at 0 phase-locks the pairs, louder). Scaling the routes instead
 * makes the macro monotonic: 0 stills every drift and keeps the shimmer.
 */
import type { LayerId } from '../layers/registry.ts';
import type { ParameterDefinition } from '../params/parameter.ts';
import type { Range } from '../range.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';

export const MACRO_IDS = [
  'intensity',
  'brightness',
  'movement',
  'density',
  'space',
  'texture',
] as const;

export type MacroId = (typeof MACRO_IDS)[number];

export type MacroValues = Readonly<Record<MacroId, number>>;

/**
 * Every macro: 0–1, 0.5 neutral. A change glides over about four seconds (three time
 * constants): slow enough to feel organic while a control is dragged, quick enough to follow.
 */
export const MACRO: ParameterDefinition = {
  unit: 'ratio',
  min: 0,
  max: 1,
  default: 0.5,
  smoothingSeconds: 4,
};

export const NEUTRAL_MACROS: MacroValues = {
  intensity: 0.5,
  brightness: 0.5,
  movement: 0.5,
  density: 0.5,
  space: 0.5,
  texture: 0.5,
};

export function isMacroId(value: string): value is MacroId {
  return (MACRO_IDS as readonly string[]).includes(value);
}

/** How much of intensity's gain each Layer takes: the bed and the low end move less. */
const INTENSITY_SHARE: Readonly<Record<LayerId, number>> = {
  'atmospheric-foundation': 0.6,
  'deep-drone': 0.6,
  'harmonic-pad': 1,
  'organic-noise': 1,
  'environmental-texture': 1,
  pulse: 1,
};

/**
 * Which side of the texture balance each Layer is on: +1 textural, −1/3 tonal. The beat is on
 * neither side: smooth or grainy, it keeps its level.
 */
const TEXTURE_SHARE: Readonly<Record<LayerId, number>> = {
  'atmospheric-foundation': -1 / 3,
  'deep-drone': -1 / 3,
  'harmonic-pad': -1 / 3,
  'organic-noise': 1,
  'environmental-texture': 1,
  pulse: 0,
};

/**
 * Intensity also leans density and brightness (by this share of their own travel), so a
 * fuller sound has more voices and a little more air, rather than just more level.
 */
const INTENSITY_DENSITY_SHARE = 0.5;
const INTENSITY_BRIGHTNESS_SHARE = 0.3;

/**
 * A macro value placed in its reach: `reach.min` at 0, `neutral` at 0.5, `reach.max` at 1,
 * linear in each half (each half has its own slope, so asymmetric reaches still pass
 * through neutral at the centre).
 */
export function reachAt(reach: Range, value: number, neutral = 0): number {
  const position = Math.min(1, Math.max(0, value));
  return position <= 0.5
    ? reach.min + (neutral - reach.min) * (position / 0.5)
    : neutral + (reach.max - neutral) * ((position - 0.5) / 0.5);
}

/** `reachAt` for a multiplying factor (neutral 1), moving evenly in ratio rather than in sum. */
export function factorAt(reach: Range, value: number): number {
  if (reach.min <= 0) return reachAt(reach, value, 1);
  return Math.exp(reachAt({ min: Math.log(reach.min), max: Math.log(reach.max) }, value));
}

/** A macro position leaned by intensity, kept inside 0–1. */
const leaned = (value: number, intensity: number, share: number) =>
  Math.min(1, Math.max(0, value + share * (intensity - 0.5)));

/** Linear gain the macros put on a Layer's output, after its level. */
export function layerGain(layer: LayerId, macros: MacroValues, soundscape: Soundscape): number {
  const { intensityDb, textureDb } = soundscape.macros;
  const db =
    INTENSITY_SHARE[layer] * reachAt(intensityDb, macros.intensity) +
    TEXTURE_SHARE[layer] * reachAt(textureDb, macros.texture);
  return 10 ** (db / 20);
}

/** Linear gain the space macro puts on the reverb and delay sends. */
export function spaceGain(macros: MacroValues, soundscape: Soundscape): number {
  return 10 ** (reachAt(soundscape.macros.spaceDb, macros.space) / 20);
}

/** A Layer's brightness Parameter with the brightness macro (and intensity's lean) applied. */
export function composeBrightness(
  base: number,
  macros: MacroValues,
  soundscape: Soundscape,
): number {
  const position = leaned(macros.brightness, macros.intensity, INTENSITY_BRIGHTNESS_SHARE);
  return Math.min(1, Math.max(0, base + reachAt(soundscape.macros.brightness, position)));
}

/**
 * The most any route may be scaled overall (the Soundscape's depth scale × this macro): the
 * Soundscape bound on depth scale (`SOUNDSCAPE_BOUNDS`, kept equal by a test; not imported,
 * which would make a module cycle). Deeper than this, pitch drift turns into vibrato.
 */
export const MAX_TOTAL_DEPTH = 1.5;

/** Factor on every modulation route for the movement macro, within `MAX_TOTAL_DEPTH`. */
export function movementDepth(macros: MacroValues, soundscape: Soundscape): number {
  const factor = factorAt(soundscape.macros.movement, macros.movement);
  return Math.min(factor, MAX_TOTAL_DEPTH / Math.max(1e-6, soundscape.modulation.depthScale));
}

/** What density means to the director: an offset on chord density, a factor on event rate. */
export interface DensityMacro {
  readonly densityOffset: number;
  readonly eventRate: number;
}

export function densityMacro(macros: MacroValues, soundscape: Soundscape): DensityMacro {
  const position = leaned(macros.density, macros.intensity, INTENSITY_DENSITY_SHARE);
  return {
    densityOffset: reachAt(soundscape.macros.density, position),
    eventRate: factorAt(soundscape.macros.eventRate, position),
  };
}

export const NEUTRAL_DENSITY: DensityMacro = { densityOffset: 0, eventRate: 1 };

/**
 * The preference dimensions personalisation learns (handoff 4), each a macro it can lean.
 * Texture weights are a separate part of personalisation, not a macro.
 */
export const PREFERENCE_DIMENSIONS = ['intensity', 'movement', 'brightness', 'density'] as const;
export type PreferenceDimension = (typeof PREFERENCE_DIMENSIONS)[number];

/** A per-dimension record of numbers. */
export type PerDimension = Readonly<Record<PreferenceDimension, number>>;

/**
 * A preference bias (personalisation, tickets 01–02), per dimension:
 * - `lean`, −1 (less) to +1 (more): scaled by the Soundscape's `personalisation.maxShift`
 *   for that direction and added to the listener's macro position;
 * - `narrowing`, 0 to 1: how far the dimension's designed variation range closes around its
 *   centre (brightness, density and intensity's swell; movement has no range of its own, so
 *   its narrowing is ignored), never below `EXPLORATION_FLOOR` of the designed width.
 * Neutral (all 0) is the designed sound exactly.
 */
export interface PreferenceBias {
  readonly lean: PerDimension;
  readonly narrowing: PerDimension;
  /**
   * Per texture source (ticket 06), a multiplier on its weight in the Soundscape: 1 as
   * designed, within `TEXTURE_WEIGHT` for a learned preference, and 0 only for an explicit ban.
   * Missing sources count as 1.
   */
  readonly textures?: Readonly<Partial<Record<TextureSource, number>>>;
}

/** The texture sources personalisation can weight: each noise colour and texture event kind. */
export const TEXTURE_SOURCES = ['pink', 'brown', 'air', 'glint', 'grain', 'resonance'] as const;
export type TextureSource = (typeof TEXTURE_SOURCES)[number];

/**
 * How far a learned preference may weight a texture: never below a quarter (a disliked texture
 * becomes rare, never gone, so the Mode keeps its character) and at most half as much again.
 * Only an explicit ban (exactly 0) removes a texture.
 */
export const TEXTURE_WEIGHT = { floor: 0.25, ceiling: 1.5 } as const;

const ZERO: PerDimension = { intensity: 0, movement: 0, brightness: 0, density: 0 };

export const NEUTRAL_PREFERENCE: PreferenceBias = { lean: ZERO, narrowing: ZERO };

/**
 * The least of a dimension's designed variation range personalisation always leaves open:
 * learning can make a Mode wander less, never stop it wandering (the engine never loops).
 */
export const EXPLORATION_FLOOR = 0.5;

const finiteIn = (value: number, min: number, max: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;

/** A bias with every value clamped to its range, and non-finite values as 0. */
export function clampPreference(bias: PreferenceBias): PreferenceBias {
  const lean = { ...ZERO };
  const narrowing = { ...ZERO };
  for (const dimension of PREFERENCE_DIMENSIONS) {
    lean[dimension] = finiteIn(bias.lean[dimension], -1, 1);
    narrowing[dimension] = finiteIn(bias.narrowing[dimension], 0, 1);
  }
  const textures: Partial<Record<TextureSource, number>> = {};
  for (const source of TEXTURE_SOURCES) {
    const value = bias.textures?.[source];
    if (value === undefined || !Number.isFinite(value) || value === 1) continue;
    // Exactly 0 is a ban; anything else stays within the learned bounds.
    textures[source] =
      value === 0 ? 0 : Math.min(TEXTURE_WEIGHT.ceiling, Math.max(TEXTURE_WEIGHT.floor, value));
  }
  return Object.keys(textures).length > 0 ? { lean, narrowing, textures } : { lean, narrowing };
}

/** The macros as the engine applies them: the listener's, leaned by the preference bias. */
export function applyPreference(
  macros: MacroValues,
  bias: PreferenceBias,
  soundscape: Soundscape,
): MacroValues {
  const leaned = { ...macros };
  for (const dimension of PREFERENCE_DIMENSIONS) {
    const lean = bias.lean[dimension];
    const cap = soundscape.personalisation.maxShift[dimension];
    const shift = lean * (lean < 0 ? cap.less : cap.more);
    leaned[dimension] = Math.min(1, Math.max(0, macros[dimension] + shift));
  }
  return leaned;
}

/** Which variation range each dimension's narrowing closes. */
const NARROWED_RANGE = {
  brightness: 'brightness',
  density: 'density',
  intensity: 'swellDb',
} as const satisfies Partial<Record<PreferenceDimension, keyof Soundscape['variation']>>;

/**
 * `soundscape` as personalised by the bias: variation ranges narrowed (`narrowVariation`) and
 * texture weights multiplied. A learned multiplier applies only to the textures the
 * Soundscape lists as eligible (`personalisation.textures`); a ban (0) applies to any, because
 * it is the listener's explicit choice. Returns `soundscape` itself when nothing changes.
 */
export function personalise(soundscape: Soundscape, bias: PreferenceBias): Soundscape {
  const narrowed = narrowVariation(soundscape, bias);
  const multipliers = bias.textures ?? {};
  const eligible = new Set<string>(soundscape.personalisation.textures);
  const factor = (source: TextureSource) => {
    const value = multipliers[source];
    if (value === undefined) return 1;
    return value === 0 || eligible.has(source) ? value : 1;
  };
  if (TEXTURE_SOURCES.every((source) => factor(source) === 1)) return narrowed;
  const { noiseColours, events } = narrowed.texture;
  return {
    ...narrowed,
    texture: {
      ...narrowed.texture,
      noiseColours: {
        pink: noiseColours.pink * factor('pink'),
        brown: noiseColours.brown * factor('brown'),
        air: noiseColours.air * factor('air'),
      },
      events: {
        glint: events.glint * factor('glint'),
        grain: events.grain * factor('grain'),
        resonance: events.resonance * factor('resonance'),
      },
    },
  };
}

/**
 * `soundscape` with its variation ranges narrowed by the bias, around each range's centre,
 * never below `EXPLORATION_FLOOR` of the designed width. Returns `soundscape` itself when
 * nothing narrows, so a neutral bias changes nothing at all.
 */
export function narrowVariation(soundscape: Soundscape, bias: PreferenceBias): Soundscape {
  const entries = Object.entries(NARROWED_RANGE) as [
    keyof typeof NARROWED_RANGE,
    keyof Soundscape['variation'],
  ][];
  if (entries.every(([dimension]) => bias.narrowing[dimension] === 0)) return soundscape;
  const variation = { ...soundscape.variation };
  for (const [dimension, field] of entries) {
    const range = soundscape.variation[field];
    const keep = 1 - bias.narrowing[dimension] * (1 - EXPLORATION_FLOOR);
    const centre = (range.min + range.max) / 2;
    const half = ((range.max - range.min) / 2) * keep;
    variation[field] = { ...range, min: centre - half, max: centre + half };
  }
  return { ...soundscape, variation };
}
