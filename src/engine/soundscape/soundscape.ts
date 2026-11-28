/**
 * The Soundscape configuration (spec: audio engine, handoff 2): the data that describes what
 * a soundscape is made of and how it may move. Sound design (handoff 3) writes one per Mode;
 * the engine ships one neutral default (`default-soundscape.ts`).
 *
 * Sound design writes a `SoundscapeInput`: any subset of the fields, with values that may be
 * wrong (a typo, a stale stored preset). `validateSoundscape` turns it into a `Soundscape`:
 * every field present, every number finite and clamped to the engine-safe bounds in
 * `SOUNDSCAPE_BOUNDS`, every range ordered. A bad value is clamped, never thrown on, so a
 * bad preset can't produce harsh or dangerous output. Only a validated `Soundscape` ever
 * reaches a Layer.
 *
 * Fields are read by the Layers as they arrive in handoff 2; each says which ticket reads it.
 */
import type { LayerId, ParameterId } from '../layers/registry.ts';
import type { Range } from '../range.ts';

/** One tone of a chord shape: a ratio to the chord's root and a relative level. */
export interface ChordTone {
  /** Frequency ratio to the chord root (1 = the root itself). Just ratios sound beatless. */
  readonly ratio: number;
  /** Relative level, 0–1. */
  readonly weight: number;
}

export interface ChordShape {
  readonly tones: readonly ChordTone[];
  /** How likely this shape is to be chosen, relative to the others. */
  readonly weight: number;
}

/** How far personalisation may shift one dimension's macro, towards less and towards more. */
export interface ShiftCap {
  readonly less: number;
  readonly more: number;
}

/** A Variation range: where a generative value may wander, and how fast at most. */
export interface VariationRange extends Range {
  /** Largest change per minute, in the value's own units: keeps evolution unobtrusive. */
  readonly maxChangePerMinute: number;
}

export interface Soundscape {
  /** Stable id, e.g. `neutral`. Free text; for display and the snapshot. */
  readonly id: string;

  /** Musical language: which pitches, which chords, where they sit, how often they change. */
  readonly harmony: {
    /** Candidate tonal roots (Hz); a Seed picks one. Read by the harmonic pad (ticket 01). */
    readonly rootsHz: readonly number[];
    /**
     * Ratios within one octave ([1, 2)) the progression may move the chord root to.
     * Read by the harmonic pads' chord progression (ticket 06).
     */
    readonly pitchSet: readonly number[];
    /** Chord shapes the pads may voice. Read by the harmonic pad (ticket 01). */
    readonly chordShapes: readonly ChordShape[];
    /**
     * Register every pad tone is kept within (Hz): a tone outside it moves by octaves until
     * it fits. Spans at least an octave. Read by the harmonic pad (ticket 01).
     */
    readonly voicingHz: Range;
    /** Seconds between chord changes. Read by the generative director (ticket 06). */
    readonly chordChangeSeconds: Range;
  };

  /** Where the soundscape sits in the spectrum. */
  readonly frequency: {
    /** Lowest intended content (Hz): the drone's high-pass (ticket 04). */
    readonly lowCutHz: number;
    /**
     * Highest intended content (Hz). Caps the harmonic pad's brightest cutoff (ticket 01)
     * and later every Layer's filters and the master guardrail (ticket 08).
     */
    readonly highCutHz: number;
    /** Overall spectral tilt, dB per octave (0 flat, negative darker). Ticket 08. */
    readonly tiltDbPerOctave: number;
  };

  /** How the soundscape moves. */
  readonly modulation: {
    /** Multiplies every drift rate: below 1 slower, above 1 livelier. Read from ticket 01. */
    readonly rateScale: number;
    /** Multiplies every drift depth: 0 still, 1 as designed. Read from ticket 01. */
    readonly depthScale: number;
    /** Scales stereo width and movement: 0 mono, 1 as designed. Read from ticket 01. */
    readonly stereoWidth: number;
  };

  /** Which sonic materials are enabled, and how often texture events happen. */
  readonly texture: {
    /** Relative weight of each noise colour; 0 disables it. Ticket 05. */
    readonly noiseColours: { readonly pink: number; readonly brown: number; readonly air: number };
    /** Relative weight of each texture event type; 0 disables it. Ticket 07. */
    readonly events: { readonly glint: number; readonly grain: number; readonly resonance: number };
    /** Texture events per minute, before the density macro. Ticket 07. */
    readonly eventsPerMinute: Range;
  };

  /** Bounds for the generative director's slow decisions (tickets 03 and 06). */
  readonly variation: {
    /** Brightness, 0–1, the pads' and foundation's filter openness. */
    readonly brightness: VariationRange;
    /** Density, 0–1: how many voices and events are active. */
    readonly density: VariationRange;
    /** Level swells in dB around nominal (negative min, positive max). */
    readonly swellDb: VariationRange;
  };

  /** Starting Layer levels and Parameter values when this soundscape loads (ticket 01). */
  readonly layers: {
    /** Layer level, 0–1, per Layer. Missing from an input: the engine default (1). */
    readonly levels: Readonly<Record<LayerId, number>>;
    /** Value per Parameter. Missing from an input: the Parameter definition's default. */
    readonly parameters: Readonly<Record<ParameterId, number>>;
  };

  /**
   * How far each Macro reaches (ticket 08): the effect at macro 0 (`min`) and at macro 1
   * (`max`). Macro 0.5 is always neutral (no change), so `min` and `max` lie either side of
   * neutral. A Mode narrows these to keep its macros inside its character.
   */
  readonly macros: {
    /** Intensity: dB on the fuller Layers (pads, noise, texture; foundation and drone at 60%). */
    readonly intensityDb: Range;
    /** Brightness: offset added to every Layer's brightness Parameter (0–1 units). */
    readonly brightness: Range;
    /** Movement: factor on the depth of every modulation route (1 neutral). */
    readonly movement: Range;
    /** Density: offset on the director's chord density (0–1 units). */
    readonly density: Range;
    /** Density: factor on texture events per minute (1 neutral). */
    readonly eventRate: Range;
    /** Space: dB on everything sent to the reverb and delay. */
    readonly spaceDb: Range;
    /** Texture: dB on the noise and texture Layers; the tonal Layers move a third as far, opposite. */
    readonly textureDb: Range;
  };

  /**
   * The Soundscape's own output trim, dB, at the master gain: how sound design levels each
   * Mode at the common loudness target when Layer levels can't (they are already near 1, and
   * darker Soundscapes measure lower in K-weighted loudness). Glides like the spectrum.
   */
  readonly output: { readonly gainDb: number };

  /**
   * How far personalisation (handoff 4) may lean each preference dimension: the most a full
   * preference bias moves its macro, in macro units (0–0.5), separately towards less and
   * towards more. Each Mode declares its own, so no amount of feedback can push it out of
   * character (Sleep can allow less movement but almost no more).
   */
  readonly personalisation: {
    /**
     * Texture sources a learned preference may re-weight (ticket 06): `pink`, `brown`, `air`,
     * `glint`, `grain`, `resonance`. A Mode leaves out a texture its character depends on. An
     * explicit ban applies to any texture.
     */
    readonly textures: readonly string[];
    readonly maxShift: {
      readonly intensity: ShiftCap;
      readonly movement: ShiftCap;
      readonly brightness: ShiftCap;
      readonly density: ShiftCap;
    };
  };

  /** The shared acoustic space (ticket 02). */
  readonly space: {
    /** Reverb decay time (RT60), seconds. */
    readonly reverbSeconds: number;
    /** Above this the reverb's return rolls off (Hz): keeps the tail soft. */
    readonly reverbDampingHz: number;
    readonly preDelaySeconds: number;
    /** Delay time, seconds: long and non-tempo, so no rhythmic echo. */
    readonly delaySeconds: number;
    /** Delay feedback, 0–1. */
    readonly delayFeedback: number;
  };
}

type DeepPartial<T> = T extends readonly (infer U)[]
  ? readonly DeepPartial<U>[]
  : T extends object
    ? { readonly [K in keyof T]?: DeepPartial<T[K]> }
    : T;

/** What sound design writes: any subset of a Soundscape. Missing fields come from the default. */
export type SoundscapeInput = DeepPartial<Soundscape>;

export type ChordShapeInput = DeepPartial<ChordShape>;
