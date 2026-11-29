/**
 * Validation of Soundscape inputs: the only way a Soundscape is made. Every number is
 * clamped into `SOUNDSCAPE_BOUNDS` (NaN and ±Infinity fall back to the default's value),
 * every range is ordered, every list is capped in length and never left empty, and missing
 * fields come from the neutral default. The result is frozen.
 */
import { LAYER_LEVEL } from '../params/parameter.ts';
import { defaultLevel, LAYER_IDS, PARAMETERS, recordOf } from '../layers/registry.ts';
import type { Range } from '../range.ts';
import { NEUTRAL_SOUNDSCAPE } from './default-soundscape.ts';
import type {
  ChordShape,
  ChordShapeInput,
  ChordTone,
  ShiftCap,
  Soundscape,
  SoundscapeInput,
  VariationRange,
} from './soundscape.ts';

/** A list's length bounds. */
interface ListBounds {
  readonly maxLength: number;
}

/**
 * Engine-safe bounds for every numeric field: what the engine can play without harsh,
 * muddy, dangerous or over-budget output, whatever sound design asks for. Wider than any
 * Mode needs; the Modes' own character comes from where they sit inside these.
 */
export const SOUNDSCAPE_BOUNDS = {
  harmony: {
    /** E1 to C4: lower is inaudible on most speakers, higher stops being a root. */
    rootHz: { min: 41.2, max: 262 },
    roots: { maxLength: 12 },
    /** Within one octave. */
    pitchRatio: { min: 1, max: 1.999 },
    pitchSet: { maxLength: 12 },
    /** Up to three octaves above the chord root. */
    toneRatio: { min: 1, max: 8 },
    toneWeight: { min: 0, max: 1 },
    /** Tones per chord: 8 tones × 2 oscillators stays inside the pad's voice budget. */
    tones: { maxLength: 8 },
    shapeWeight: { min: 0, max: 1 },
    shapes: { maxLength: 8 },
    /** Lowest pad tone: below 40 Hz is drone territory and muddies the low end. */
    voicingMinHz: { min: 40, max: 400 },
    /** Highest pad tone: above 2 kHz a sustained tone starts to whistle. */
    voicingMaxHz: { min: 160, max: 2000 },
    /** Chord changes: never sooner than 20 s (a switch, not a drift), never over 10 min. */
    chordChangeSeconds: { min: 20, max: 600 },
  },
  frequency: {
    lowCutHz: { min: 25, max: 200 },
    /** Never darker than 1.5 kHz (muffled), never brighter than 12 kHz (harsh). */
    highCutHz: { min: 1500, max: 12000 },
    tiltDbPerOctave: { min: -6, max: 0 },
  },
  modulation: {
    rateScale: { min: 0.25, max: 4 },
    /** Up to 1.5× the designed depths: wider than that, pitch drift turns into vibrato. */
    depthScale: { min: 0, max: 1.5 },
    stereoWidth: { min: 0, max: 1 },
  },
  texture: {
    weight: { min: 0, max: 1 },
    /** At most one event every two seconds: sparse, never busy. */
    eventsPerMinute: { min: 0, max: 30 },
  },
  variation: {
    unit: { min: 0, max: 1 },
    unitChangePerMinute: { min: 0, max: 0.5 },
    swellDb: { min: -12, max: 3 },
    swellChangePerMinute: { min: 0, max: 6 },
  },
  space: {
    reverbSeconds: { min: 0.5, max: 12 },
    reverbDampingHz: { min: 1000, max: 10000 },
    preDelaySeconds: { min: 0, max: 0.12 },
    /** 0.25–2 s: shorter is a slap, and both ends kept clear of a tempo by the delay itself. */
    delaySeconds: { min: 0.25, max: 2 },
    /** Never self-oscillating. */
    delayFeedback: { min: 0, max: 0.6 },
  },
  /**
   * Macro reach: `low` bounds the effect at macro 0, `high` at macro 1; each side includes
   * neutral, so a macro never reverses direction. Kept inside what the limiter never has to
   * catch (+6 dB at most) and what the filters and modulation stay musical at.
   */
  macros: {
    intensityDbLow: { min: -12, max: 0 },
    intensityDbHigh: { min: 0, max: 4 },
    brightnessLow: { min: -0.5, max: 0 },
    brightnessHigh: { min: 0, max: 0.5 },
    movementLow: { min: 0, max: 1 },
    /** With the depth scale, never past 1.5× the designed depths (`MAX_TOTAL_DEPTH`). */
    movementHigh: { min: 1, max: 1.5 },
    densityLow: { min: -0.5, max: 0 },
    densityHigh: { min: 0, max: 0.5 },
    eventRateLow: { min: 0.1, max: 1 },
    eventRateHigh: { min: 1, max: 3 },
    spaceDbLow: { min: -24, max: 0 },
    spaceDbHigh: { min: 0, max: 6 },
    textureDbLow: { min: -12, max: 0 },
    textureDbHigh: { min: 0, max: 9 },
  },
  personalisation: {
    /** Half a macro's travel at most: personalisation refines a Mode, never redesigns it. */
    maxShift: { min: 0, max: 0.5 },
  },
  output: {
    /** ±6 dB: enough to level a dark Mode; more would hide a gain-staging fault. */
    gainDb: { min: -6, max: 6 },
  },
} as const satisfies Record<string, Record<string, Range | ListBounds>>;

const DEFAULT = NEUTRAL_SOUNDSCAPE;

/** `value` clamped into `bounds`; `fallback` (itself clamped) if not a finite number. */
function clamp(value: unknown, bounds: Range, fallback: number): number {
  const finite = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(bounds.max, Math.max(bounds.min, finite));
}

/** A range with both ends clamped into `bounds` and ordered. */
function clampRange(value: Partial<Range> | undefined, bounds: Range, fallback: Range): Range {
  const a = clamp(value?.min, bounds, fallback.min);
  const b = clamp(value?.max, bounds, fallback.max);
  return { min: Math.min(a, b), max: Math.max(a, b) };
}

/** A macro's reach: its macro-0 end clamped into `low`, its macro-1 end into `high`. */
function clampReach(
  value: Partial<Range> | undefined,
  low: Range,
  high: Range,
  fallback: Range,
): Range {
  return { min: clamp(value?.min, low, fallback.min), max: clamp(value?.max, high, fallback.max) };
}

/** The texture sources a Soundscape may name: unknown names are dropped, duplicates removed. */
const TEXTURE_NAMES = ['pink', 'brown', 'air', 'glint', 'grain', 'resonance'];
function validTextures(value: unknown, fallback: readonly string[]): readonly string[] {
  if (!Array.isArray(value)) return fallback;
  return TEXTURE_NAMES.filter((name) => value.includes(name));
}

/** A personalisation shift cap, each direction clamped into the engine bound. */
function clampCap(value: Partial<ShiftCap> | undefined, fallback: ShiftCap): ShiftCap {
  const bounds = SOUNDSCAPE_BOUNDS.personalisation.maxShift;
  return {
    less: clamp(value?.less, bounds, fallback.less),
    more: clamp(value?.more, bounds, fallback.more),
  };
}

function clampVariation(
  value: Partial<VariationRange> | undefined,
  bounds: Range,
  rateBounds: Range,
  fallback: VariationRange,
): VariationRange {
  return {
    ...clampRange(value, bounds, fallback),
    maxChangePerMinute: clamp(value?.maxChangePerMinute, rateBounds, fallback.maxChangePerMinute),
  };
}

/**
 * A list mapped through `item`, invalid entries dropped, capped at `maxLength`; the
 * fallback list if nothing usable is left.
 */
function clampList<In, Out>(
  value: readonly In[] | undefined,
  { maxLength }: ListBounds,
  item: (entry: In) => Out | null,
  fallback: readonly Out[],
): readonly Out[] {
  const items = (Array.isArray(value) ? value : [])
    .map(item)
    .filter((entry): entry is Out => entry !== null)
    .slice(0, maxLength);
  return items.length > 0 ? items : fallback;
}

/** A number clamped into bounds, or null if it isn't a finite number (dropped from a list). */
const finiteIn = (value: unknown, bounds: Range): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? clamp(value, bounds, value) : null;

/** Shift `frequency` by octaves until it lies in `range` (which spans at least an octave). */
export function foldIntoRange(frequency: number, range: Range): number {
  let folded = frequency;
  while (folded > range.max) folded /= 2;
  while (folded < range.min) folded *= 2;
  return folded;
}

function validateHarmony(input: SoundscapeInput['harmony']): Soundscape['harmony'] {
  const bounds = SOUNDSCAPE_BOUNDS.harmony;
  const fallbackShapes: readonly ChordShape[] = DEFAULT.harmony.chordShapes;

  const tone = (entry: Partial<ChordTone> | undefined): ChordTone | null => {
    const ratio = finiteIn(entry?.ratio, bounds.toneRatio);
    return ratio === null ? null : { ratio, weight: clamp(entry?.weight, bounds.toneWeight, 0) };
  };
  const shape = (entry: ChordShapeInput | undefined): ChordShape | null => {
    const tones = clampList(entry?.tones, bounds.tones, tone, []);
    // A shape with no audible tone would be a silent chord.
    if (!tones.some(({ weight }) => weight > 0)) return null;
    return { tones, weight: clamp(entry?.weight, bounds.shapeWeight, 1) };
  };

  const low = clamp(input?.voicingHz?.min, bounds.voicingMinHz, DEFAULT.harmony.voicingHz.min);
  // At least an octave of room, so every tone can be folded into the register.
  const high = Math.max(
    2 * low,
    clamp(input?.voicingHz?.max, bounds.voicingMaxHz, DEFAULT.harmony.voicingHz.max),
  );

  const shapes = clampList(input?.chordShapes, bounds.shapes, shape, fallbackShapes);
  return {
    rootsHz: clampList(
      input?.rootsHz,
      bounds.roots,
      (value) => finiteIn(value, bounds.rootHz),
      DEFAULT.harmony.rootsHz,
    ),
    pitchSet: clampList(
      input?.pitchSet,
      bounds.pitchSet,
      (value) => finiteIn(value, bounds.pitchRatio),
      DEFAULT.harmony.pitchSet,
    ),
    // If every shape has zero weight none could be chosen: weigh them equally instead.
    chordShapes: shapes.some(({ weight }) => weight > 0)
      ? shapes
      : shapes.map((each) => ({ ...each, weight: 1 })),
    voicingHz: { min: low, max: high },
    chordChangeSeconds: clampRange(
      input?.chordChangeSeconds,
      bounds.chordChangeSeconds,
      DEFAULT.harmony.chordChangeSeconds,
    ),
  };
}

function validateLayers(input: SoundscapeInput['layers']): Soundscape['layers'] {
  const levels: Partial<Record<string, number>> = input?.levels ?? {};
  const parameters: Partial<Record<string, number>> = input?.parameters ?? {};
  return {
    levels: recordOf(
      LAYER_IDS.map((id) => [id, clamp(levels[id], LAYER_LEVEL, defaultLevel(id))] as const),
    ),
    parameters: recordOf(
      PARAMETERS.map(
        ({ id, definition }) =>
          [id, clamp(parameters[id], definition, definition.default)] as const,
      ),
    ),
  };
}

/** Turn any Soundscape input into a complete, engine-safe, frozen Soundscape. */
export function validateSoundscape(input: SoundscapeInput = {}): Soundscape {
  const b = SOUNDSCAPE_BOUNDS;
  const d = DEFAULT;
  const frequency = input.frequency;
  const modulation = input.modulation;
  const texture = input.texture;
  const variation = input.variation;
  const space = input.space;

  const soundscape: Soundscape = {
    id: typeof input.id === 'string' && input.id.length > 0 ? input.id : d.id,
    harmony: validateHarmony(input.harmony),
    frequency: {
      lowCutHz: clamp(frequency?.lowCutHz, b.frequency.lowCutHz, d.frequency.lowCutHz),
      highCutHz: clamp(frequency?.highCutHz, b.frequency.highCutHz, d.frequency.highCutHz),
      tiltDbPerOctave: clamp(
        frequency?.tiltDbPerOctave,
        b.frequency.tiltDbPerOctave,
        d.frequency.tiltDbPerOctave,
      ),
    },
    modulation: {
      rateScale: clamp(modulation?.rateScale, b.modulation.rateScale, d.modulation.rateScale),
      depthScale: clamp(modulation?.depthScale, b.modulation.depthScale, d.modulation.depthScale),
      stereoWidth: clamp(
        modulation?.stereoWidth,
        b.modulation.stereoWidth,
        d.modulation.stereoWidth,
      ),
    },
    texture: {
      noiseColours: {
        pink: clamp(texture?.noiseColours?.pink, b.texture.weight, d.texture.noiseColours.pink),
        brown: clamp(texture?.noiseColours?.brown, b.texture.weight, d.texture.noiseColours.brown),
        air: clamp(texture?.noiseColours?.air, b.texture.weight, d.texture.noiseColours.air),
      },
      events: {
        glint: clamp(texture?.events?.glint, b.texture.weight, d.texture.events.glint),
        grain: clamp(texture?.events?.grain, b.texture.weight, d.texture.events.grain),
        resonance: clamp(texture?.events?.resonance, b.texture.weight, d.texture.events.resonance),
      },
      eventsPerMinute: clampRange(
        texture?.eventsPerMinute,
        b.texture.eventsPerMinute,
        d.texture.eventsPerMinute,
      ),
    },
    variation: {
      brightness: clampVariation(
        variation?.brightness,
        b.variation.unit,
        b.variation.unitChangePerMinute,
        d.variation.brightness,
      ),
      density: clampVariation(
        variation?.density,
        b.variation.unit,
        b.variation.unitChangePerMinute,
        d.variation.density,
      ),
      swellDb: clampVariation(
        variation?.swellDb,
        b.variation.swellDb,
        b.variation.swellChangePerMinute,
        d.variation.swellDb,
      ),
    },
    layers: validateLayers(input.layers ?? d.layers),
    output: { gainDb: clamp(input.output?.gainDb, b.output.gainDb, d.output.gainDb) },
    personalisation: {
      textures: validTextures(input.personalisation?.textures, d.personalisation.textures),
      maxShift: {
        intensity: clampCap(
          input.personalisation?.maxShift?.intensity,
          d.personalisation.maxShift.intensity,
        ),
        movement: clampCap(
          input.personalisation?.maxShift?.movement,
          d.personalisation.maxShift.movement,
        ),
        brightness: clampCap(
          input.personalisation?.maxShift?.brightness,
          d.personalisation.maxShift.brightness,
        ),
        density: clampCap(
          input.personalisation?.maxShift?.density,
          d.personalisation.maxShift.density,
        ),
      },
    },
    macros: {
      intensityDb: clampReach(
        input.macros?.intensityDb,
        b.macros.intensityDbLow,
        b.macros.intensityDbHigh,
        d.macros.intensityDb,
      ),
      brightness: clampReach(
        input.macros?.brightness,
        b.macros.brightnessLow,
        b.macros.brightnessHigh,
        d.macros.brightness,
      ),
      movement: clampReach(
        input.macros?.movement,
        b.macros.movementLow,
        b.macros.movementHigh,
        d.macros.movement,
      ),
      density: clampReach(
        input.macros?.density,
        b.macros.densityLow,
        b.macros.densityHigh,
        d.macros.density,
      ),
      eventRate: clampReach(
        input.macros?.eventRate,
        b.macros.eventRateLow,
        b.macros.eventRateHigh,
        d.macros.eventRate,
      ),
      spaceDb: clampReach(
        input.macros?.spaceDb,
        b.macros.spaceDbLow,
        b.macros.spaceDbHigh,
        d.macros.spaceDb,
      ),
      textureDb: clampReach(
        input.macros?.textureDb,
        b.macros.textureDbLow,
        b.macros.textureDbHigh,
        d.macros.textureDb,
      ),
    },
    space: {
      reverbSeconds: clamp(space?.reverbSeconds, b.space.reverbSeconds, d.space.reverbSeconds),
      reverbDampingHz: clamp(
        space?.reverbDampingHz,
        b.space.reverbDampingHz,
        d.space.reverbDampingHz,
      ),
      preDelaySeconds: clamp(
        space?.preDelaySeconds,
        b.space.preDelaySeconds,
        d.space.preDelaySeconds,
      ),
      delaySeconds: clamp(space?.delaySeconds, b.space.delaySeconds, d.space.delaySeconds),
      delayFeedback: clamp(space?.delayFeedback, b.space.delayFeedback, d.space.delayFeedback),
    },
  };
  return deepFreeze(soundscape);
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) deepFreeze(child);
    Object.freeze(value);
  }
  return value;
}
