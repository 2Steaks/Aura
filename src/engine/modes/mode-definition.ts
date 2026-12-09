/**
 * The Mode definition and Preset types (sound design, handoff 3).
 *
 * A Mode definition is the designed behaviour of one Mode: how long it takes to transition
 * into, how long its Scenes hold and ramp, the hard ceiling on how fast it may change, its
 * Scene set, its listener-control defaults and (for Sleep) the session-long curve. It is
 * shared by every Preset of that Mode.
 *
 * A Preset is one tuned starting point inside a Mode: the Soundscape configuration the engine
 * actually loads. The flagship Preset of each Mode ships with this phase; the format allows
 * more later. All of this is data; the behaviour lives in the engine.
 *
 * See docs/sound-design-language.md and docs/modes/ for the design these implement.
 */
import type { ParameterId } from '../layers/registry.ts';
import type { NatureScene, NatureSourceId } from '../nature/grid.ts';
import type { RecordedLane } from '../recorded/recorded-bus.ts';
import type { Piece } from '../manifest/player.ts';
import type { Range } from '../range.ts';
import type { SoundscapeInput } from '../soundscape/soundscape.ts';
import type { ModeId } from './mode.ts';

/** One designed state the conductor can hold. Scenes are close neighbours, not sections. */
export interface SceneDefinition {
  /** Stable id, for logs and the snapshot. */
  readonly id: string;
  /** Display name; describes character only. */
  readonly name: string;
  /** Relative likelihood. 0 disables the scene. */
  readonly weight: number;
  /**
   * Partial changes applied on top of the Preset's Soundscape while the scene holds. Validated
   * like any other Soundscape input, so a scene can never leave the engine-safe bounds.
   */
  readonly overrides: SoundscapeInput;
}

/** The mode-relative listener controls' starting positions. */
export interface MacroDefaults {
  /** 0–1; fuller or sparser within the mode's ranges. */
  readonly intensity: number;
  /** 0–1; more or less movement and evolution within the mode's maximum rate. */
  readonly movement: number;
  /** 0–1; more pitched or more textural. */
  readonly texture: number;
}

/** The designed behaviour shared by every Preset of one Mode. */
export interface ModeDefinition {
  readonly id: ModeId;
  /** Display name, exactly one of the four Mode names. */
  readonly name: string;
  /** Short character description, never a claimed effect. */
  readonly character: string;
  /** Seconds a transition into this Mode takes. Must be within 10–20. */
  readonly transitionSeconds: number;
  /**
   * Fade-out when stop is pressed without a duration, seconds (default: the engine's short
   * fade). Sleep's is long, so stopping never wakes anyone.
   */
  readonly stopFadeSeconds?: number;
  /**
   * How this Mode tempers the Nature blender's sources (ADR 0021), dB below as designed (≤ 0):
   * sharp or looming sounds sit further back where they would pull attention or wake someone.
   * Sources not named are as designed. The listener's blend and level are untouched.
   */
  readonly natureTrimDb?: Readonly<Partial<Record<NatureSourceId, number>>>;
  /** How long a Scene holds, seconds. */
  readonly sceneDwellSeconds: Range;
  /** How long a change into a Scene takes, seconds. */
  readonly sceneRampSeconds: Range;
  /** Hard ceiling on how fast the conductor may move, per minute. */
  readonly maxChangePerMinute: {
    readonly brightness: number;
    readonly density: number;
    readonly swellDb: number;
  };
  /** Designed states, chosen by weight without recent repeats. */
  readonly scenes: readonly SceneDefinition[];
  /**
   * Starting positions of Intensity, Movement and Texture. 0.5 means the Preset exactly as
   * designed (the engine's macro neutral), which is what every flagship ships with: a
   * Preset's character is tuned in its data, not by starting a macro off-centre.
   */
  readonly macroDefaults: MacroDefaults;
  /**
   * Optional session-long curve (Sleep): the top end darkens and movement slows across a long
   * session without a step. Absent for the other Modes.
   */
  readonly sessionCurve?: {
    /** Nominal duration the curve is designed against, seconds. */
    readonly seconds: number;
    /** High-cut target at the end, Hz. The Preset's value is the start. */
    readonly highCutHz: number;
    /** Brightness-range target offset at the end (negative darkens). */
    readonly brightnessDelta: number;
    /** Multipliers applied to the Preset's modulation scales at the end. */
    readonly rateScale: number;
    readonly depthScale: number;
  };
}

/**
 * The controls a Soundscape can show the listener (ADR 0023): the three Listening macros, the
 * Colour control (with `ModePreset.colour`), the beat and the Nature blender. Volume and the
 * timer belong to the app and are always there, and so are a aura-studio piece's layers
 * when the Soundscape has one (ADR 0027): they are its own by definition.
 */
export const SOUNDSCAPE_CONTROLS = [
  'intensity',
  'texture',
  'movement',
  'colour',
  'beat',
  'nature',
] as const;
export type SoundscapeControl = (typeof SOUNDSCAPE_CONTROLS)[number];

/** One axis of a Colour control: 0–1 onto a Parameter, its centre the design's own value. */
export interface ColourAxis {
  readonly parameter: ParameterId;
  readonly min: number;
  readonly centre: number;
  readonly max: number;
}

/**
 * What a Soundscape is made of, decided when its Preset is built: the Mode's music (with any
 * recorded lanes, a piece or Nature beside it), recordings alone, a Nature scene, a aura-studio
 * piece playing its own music, or a rendered noise bed (ADR 0024, ADR 0028, ADR 0031).
 */
export type SoundscapeKind = 'music' | 'recordings' | 'nature' | 'piece' | 'noise-bed';

/** One tuned starting point inside a Mode. */
export interface ModePreset {
  /** Globally unique id, e.g. `deep-focus.flagship`. */
  readonly id: string;
  readonly mode: ModeId;
  readonly name: string;
  /**
   * What it is made of. The compiler decides it once and later modules read the settled
   * consequences (`soundscape-kind.ts`): Scenes, controls, acceptance profile and whether the
   * listener's Nature blend moves the scene. Absent on an ad-hoc test Preset: inferred there.
   */
  readonly kind?: SoundscapeKind;
  /**
   * A designed Soundscape's own words and icon (ADR 0024); the catalogue's Presets have their
   * copy in the app instead. The icon names one of the app's Soundscape icons.
   */
  readonly description?: string;
  readonly icon?: string;
  /** The Soundscape configuration loaded when this Preset is selected. */
  readonly soundscape: SoundscapeInput;
  /**
   * Its own Scenes, in place of the Mode's (ADR 0018). For a Preset whose character the
   * Mode's Scenes would undo: a Scene's overrides are absolute, so the Mode's would bring
   * back what the Preset leaves out. The Mode's timing, transitions and limits still apply.
   */
  readonly scenes?: readonly SceneDefinition[];
  /**
   * The controls the listener sees for this Soundscape, in order (ADR 0023), and only these: a
   * Soundscape without `beat` or `nature` plays neither. Every catalogue Preset declares it.
   */
  readonly controls?: readonly SoundscapeControl[];
  /**
   * A designed nature scene (ADR 0024), heard in place of the listener's Nature blend while
   * this Preset plays. A nature Soundscape mutes its Layers and carries one.
   */
  readonly nature?: NatureScene;
  /**
   * Recorded lanes (ADR 0025, ADR 0026): sets of recordings the engine re-sequences (phrases)
   * or scatters (one-shots) over this Preset's Layers, which become its bed. Tonal phrases are
   * in one key: the Preset's harmony roots there.
   */
  readonly recorded?: readonly RecordedLane[];
  /**
   * A aura-studio piece (ADR 0027), performed from its manifest under this Preset's music,
   * each of its layers under the listener's control. Its recordings come in through
   * `setPieceBank`; until then it is silent.
   */
  readonly piece?: Piece;
  /**
   * A rendered noise bed for phones (ADR 0031): the folder under `src/engine/beds/<asset>/`.
   * Only the reduced tier plays it; the full tier and every failure path stay live.
   */
  readonly noiseBed?: { readonly asset: string };
  /**
   * A Colour control the listener sees for this Preset: the Sound controls' slider, 0–1, maps
   * onto `parameter`, its centre onto `centre` (the design's own value) and its ends onto `min`
   * and `max` (a range sound design has checked against the Mode's limits), linearly in each
   * half. Set, it holds against the Scenes, as any override does. With `depth`, the control is
   * a field (soundscape-library ticket 03): across it is this axis, down it is `depth`'s, mapped
   * the same way (the field's bottom is `depth.max`).
   */
  readonly colour?: ColourAxis & { readonly depth?: ColourAxis };
}
