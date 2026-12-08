import { afterAudioTime } from './audio-clock.ts';
import { CONTROL_TICK_SECONDS, createControlClock } from './clock/control-clock.ts';
import { createConductor, type Conductor, type ConductorScene } from './conductor/conductor.ts';
import { createDirector, type Chord } from './director/director.ts';
import { createHarmonicCentre } from './harmony/harmonic-centre.ts';
import { createModulationBank, type MovementState } from './modulation/modulation-bank.ts';
import { FADE_OUT_SECONDS } from './fade-envelope.ts';
import { createLayerBank } from './layers/layer-bank.ts';
import { isLayerId, parseParameterId, type LayerId, type ParameterId } from './layers/registry.ts';
import {
  createMasterBus,
  DISPOSE_FADE_SECONDS,
  MASTER_BUS_LATENCY_SECONDS,
  type OutputLevel,
  DEFAULT_VOLUME,
} from './master-bus.ts';
import {
  densityMacro,
  isMacroId,
  MACRO,
  movementDepth,
  NEUTRAL_MACROS,
  NEUTRAL_PREFERENCE,
  applyPreference,
  clampPreference,
  personalise,
  type MacroId,
  type PreferenceBias,
  type MacroValues,
} from './macros/macros.ts';
import { connectSummed } from './mix.ts';
import {
  createSleepTimer,
  windDownSoundscape,
  windDownTargets,
  type SleepTimerState,
} from './sleep/wind-down.ts';
import { clampToRange } from './params/parameter.ts';
import { DEFAULT_MODE, isModeId, type ModeId } from './modes/mode.ts';
import type { ModeDefinition, ModePreset } from './modes/mode-definition.ts';
import { createPresetSelection, type SelectedPreset } from './modes/preset-selection.ts';
import {
  DEFAULT_QUALITY_TIER,
  isQualityTier,
  QUALITY_LIMITS,
  type QualityTier,
} from './quality.ts';
import { createRandomSource, randomSeed, type RandomSource } from './random/random-source.ts';
import type { Soundscape, SoundscapeInput } from './soundscape/soundscape.ts';
import { createSpaceStage, reverbWorkletAvailable } from './space/space-stage.ts';
import type { BeatSampleBank } from './pulse/beat-bank.ts';
import { noiseWorkletAvailable } from './noise/noise-source.ts';
import { natureWeights, type NatureBlend, type NatureScene } from './nature/grid.ts';
import type { NoiseBedBank } from './beds/player.ts';
import { createNatureBus, type NatureState } from './nature/nature-bus.ts';
import { natureRecordings, type NatureRecordings } from './nature/recordings.ts';
import {
  createRecordedBus,
  type RecordedBank,
  type RecordedState,
} from './recorded/recorded-bus.ts';
import {
  createManifestPlayer,
  type PieceBank,
  type PieceFetch,
  type PieceLayerSetting,
  type PieceState,
} from './manifest/player.ts';

/**
 * The Engine facade's implementation (architecture §4). Other modules import the public
 * surface from `index.ts`, never this file; only engine tests reach in here, for
 * `createEngineWithDrive`.
 */

export interface EngineOptions {
  /** Live AudioContext in the app, OfflineAudioContext in tests. Always injected. */
  context: BaseAudioContext;
  /** Seeded Random source. Defaults to one seeded once from crypto.getRandomValues. */
  random?: RandomSource;
  /**
   * The Soundscape configuration each Mode plays (sound design, handoff 3). Each is
   * validated (clamped to engine-safe bounds) when the engine is created; a Mode without
   * one plays the neutral default. See ADR 0005.
   */
  soundscapes?: Partial<Record<ModeId, SoundscapeInput>>;
  /**
   * Tuned Presets (sound design, handoff 3). A Mode's first Preset is its default unless
   * `soundscapes` names one for that Mode; `setMode(mode, presetId)` selects another.
   */
  presets?: readonly ModePreset[];
  /**
   * The designed behaviour per Mode. A Mode with a definition is evolved by the conductor
   * through its Scenes (ADR 0011); a Mode without one holds its Soundscape.
   */
  modes?: Partial<Record<ModeId, ModeDefinition>>;
  /**
   * Use native fallbacks even if the engine's AudioWorklet modules are loaded (tests of the
   * fallback path). Default false: worklets are used whenever `loadEngineWorklets` has loaded
   * them on this context (ADR 0008).
   */
  disableWorklets?: boolean;
  /**
   * The Nature sources that play a recording, and their pieces (ADR 0029). Default: every imported
   * `nature-<source>` piece (`natureRecordings`); `{}` keeps every source synthesised (tests of the
   * bus's own behaviour, which synthesis renders deterministically).
   */
  natureRecordings?: NatureRecordings;
  /** Starting quality tier (ticket 10); default `full`. Unknown values fall back to it. */
  qualityTier?: QualityTier;
  /**
   * The rendered Coloured noise bed for the starting Preset, if the app already has its first
   * chunk (ADR 0031). The reduced tier plays it; the full tier ignores it.
   */
  noiseBed?: NoiseBedBank | null;
}

/** Read-only, serialisable view of the engine's state. */
export interface EngineSnapshot {
  readonly playing: boolean;
  /** Whether AudioWorklet DSP is in use, or the native fallbacks (ADR 0008). */
  readonly worklets: 'active' | 'fallback';
  /** The quality tier in force (ticket 10). */
  readonly qualityTier: QualityTier;
  /** Which reverb is built (ADR 0020): the reduced tier's algorithmic room, or the convolver. */
  readonly reverb: 'convolution' | 'algorithmic';
  /** Whether the Pulse has its recorded hits (ADR 0022) or synthesises them. */
  readonly beatSamples: 'recorded' | 'synthesised';
  /** Whether the noise Layer plays a rendered bed or live noise (ADR 0031). */
  readonly noiseSource: 'live' | 'bed';
  /** The stem player (ADR 0025): the set chosen, the phrases scheduled, whether it has any. */
  readonly recorded: RecordedState & { readonly hasBank: boolean };
  /** The Seed of the engine's Random source: with the same calls, the same sound again. */
  readonly seed: number;
  readonly mode: ModeId;
  /** The selected Preset's id, or null when the Soundscape did not come from a Preset. */
  readonly preset: string | null;
  /** The listener's master volume, 0–1 (handoff 5), separate from intensity. */
  readonly volume: number;
  /**
   * Layer levels and Parameters the listener set through the facade (handoff 5): they hold
   * against the conductor's Scenes until `resetOverrides` or a Mode change.
   */
  readonly overrides: Overrides;
  /**
   * After a stop: the context time the output is silent from (the fade's end); null while
   * playing or before the first start. The lifecycle suspends the context once it has passed.
   */
  readonly silentAt: number | null;
  /**
   * What the graph is doing right now, read from it rather than from the settings (QA,
   * handoff 7): the safety limiter's gain reduction (dB, 0 when idle, which it should be at
   * normal levels), and the volume and each Layer's level as currently heard, mid-glide.
   */
  readonly observed: {
    readonly limiterReductionDb: number;
    readonly volume: number;
    readonly layerLevels: Readonly<Record<LayerId, number>>;
  };
  /**
   * The Soundscape the Layers read, as validated: the Preset's, with the current Scene's
   * changes merged in while the conductor runs.
   */
  readonly soundscape: Soundscape;
  /** The Scene the conductor is holding or ramping into, or null for a Mode without Scenes. */
  readonly scene: ConductorScene | null;
  /** The sleep timer, or null when none runs (ticket 11). */
  readonly sleepTimer: SleepTimerState | null;
  /**
   * How far the wind-down has gone, 0–1: 0 at full, 1 at its end. Falls back smoothly after a
   * cancel or extend.
   */
  readonly windDown: number;
  /** Layer level per Layer, 0–1, as clamped (the target, not the mid-ramp value). */
  readonly layerLevels: Readonly<Record<LayerId, number>>;
  /** Value per Parameter, as clamped to its safe range (the target, not mid-ramp). */
  readonly parameters: Readonly<Record<ParameterId, number>>;
  /**
   * The harmonic centre (the tonal root every Layer plays in, Hz) and the chord the pads are
   * playing or moving into, from the generative director.
   */
  readonly harmony: {
    readonly rootHz: number;
    readonly chord: {
      /** Counts up by one with each chord change. */
      readonly index: number;
      readonly rootHz: number;
      readonly tonesHz: readonly number[];
      /** Context time this chord's change began. */
      readonly since: number;
    };
  };
  /** Slow movement now: the slowest cycle's phase, the brightness walk and the swell. */
  readonly movement: MovementState;
  /**
   * How much each Layer is sounding, 0–1: its level (after the taper) times its fade state.
   * Computed from schedules, so it is cheap and slow-moving, for the visualisation.
   */
  readonly activity: Readonly<Record<LayerId, number>>;
  /**
   * Short-lived events, the texture's and the pulse's hits: sounding now (at most 4 texture
   * events and 8 hits), built and waiting for their start (cued up to 5 s ahead, hits up to
   * 4 s), and the AudioNodes both hold. Each event's nodes are released when it ends, so over
   * a long session these stay small. A muted pulse builds no hits.
   */
  readonly events: { readonly active: number; readonly scheduled: number; readonly nodes: number };
  /** Each Macro's value, 0–1 (0.5 neutral), as clamped: the target, not mid-glide. */
  readonly macros: MacroValues;
  /** The preference bias in force (all 0 until personalisation applies one). */
  readonly preferenceBias: PreferenceBias;
  /**
   * The macros as applied: the listener's, leaned by the preference bias within the
   * Soundscape's caps. What the listener is actually hearing (a soundscape fingerprint reads
   * these).
   */
  readonly appliedMacros: MacroValues;
  /**
   * A Soundscape transition under way (a Mode change while playing, ticket 09): when it
   * began, when it will have finished (the pads' transition chord may wait for a change
   * already under way), and how far along it is, 0–1. Null when none is.
   */
  readonly transition: {
    readonly startsAt: number;
    readonly endsAt: number;
    readonly progress: number;
  } | null;
  /** The Nature blender (ADR 0021): the blend, each source's weight, and what is built. */
  readonly nature: NatureState;
  /**
   * The Preset's aura-studio piece (ADR 0027): which, where it is on its own timeline,
   * whether its recordings are in, and each layer's level, mute and progress.
   */
  readonly piece: PieceState;
}

/** How fast a Nature Soundscape's scene follows the blender's marker (as the blend does). */
const BLEND_GLIDE_SECONDS = 0.25;

/** A transition's length without Mode definitions: several seconds, never a cut. */
export const DEFAULT_TRANSITION_SECONDS = 10;

/** The longer of the two Modes' transition times (sound design), or the default. */
function transitionSeconds(
  from: ModeDefinition | undefined,
  to: ModeDefinition | undefined,
): number {
  const times = [from?.transitionSeconds, to?.transitionSeconds].filter(
    (seconds): seconds is number => seconds !== undefined,
  );
  return times.length > 0 ? Math.max(...times) : DEFAULT_TRANSITION_SECONDS;
}

/** The listener's own Layer levels and Parameters, by id. */
export interface Overrides {
  readonly layerLevels: Readonly<Partial<Record<LayerId, number>>>;
  readonly parameters: Readonly<Partial<Record<ParameterId, number>>>;
}

export interface Engine {
  /** Begin playback with a fade-in. No-op if already playing. */
  start(): void;
  /**
   * Fade out to silence, then release the sound sources. No-op if not playing. The fade lasts
   * `fadeSeconds` (clamped to `STOP_FADE_SECONDS`), or the Mode's own stop fade (Sleep's is
   * 20 s), or the engine's short default.
   */
  stop(fadeSeconds?: number): void;
  /**
   * The system cut the output (a call, another app, the device locking): the context is
   * suspended mid-sound. Silence the output at the current moment, which nobody hears, since
   * nothing is sounding, and stop, so that when the context runs again the sound doesn't
   * jump back in at full level: the next `start` fades in from silence. No-op if not playing.
   */
  interrupt(): void;
  /**
   * Stop on its own after `seconds`, on the audio clock. The last stretch is a wind-down (20%
   * of the timer, 2–5 minutes): quieter, darker and slower together, then silence and stop.
   * With `windDownSeconds`, the listener's own wind-down length, clamped the same way (2–5
   * minutes, never longer than the timer). Replaces any running timer; non-positive or
   * non-finite values are ignored.
   */
  setSleepTimer(seconds: number, windDownSeconds?: number): void;
  /** Push the timer's end back by `seconds` (starting one if none runs). */
  extendSleepTimer(seconds: number): void;
  /** Cancel the timer; a wind-down under way recovers smoothly. */
  cancelSleepTimer(): void;
  /**
   * Select a Mode, loading its default Soundscape or, with `presetId`, that Preset of the
   * Mode, and start the conductor evolving it through the Mode's Scenes. Not playing: the
   * next start sounds as an engine created in that Mode would. Playing: a transition
   * (ticket 09) over the longer of the two Modes' transition times (default
   * `DEFAULT_TRANSITION_SECONDS`): the root stays if the new Soundscape offers it, the pads
   * voice-lead into its vocabulary, the other Layers cross-fade into new Blooms, and levels,
   * Parameters, macro reach and the master spectrum glide. The room follows from the next
   * start. Unknown values (e.g. from a stale preset), and Preset ids of another Mode, are
   * ignored.
   */
  setMode(mode: ModeId, presetId?: string): void;
  /**
   * Set a Layer's level, 0–1. Out-of-range values are clamped; the change is smoothed. It is
   * the listener's override: the conductor's Scenes leave it alone until `resetOverrides` or
   * the next `setMode`.
   */
  setLayerLevel(layer: LayerId, level: number): void;
  /** Set a Parameter. Clamped to its safe range; the change is smoothed. An override too. */
  setParameter(id: ParameterId, value: number): void;
  /**
   * Hand every overridden Layer level and Parameter back to the design: each glides to what
   * the current Soundscape (and Scene) asks for, and Scenes move them again.
   */
  resetOverrides(): void;
  /**
   * Set a Macro, 0–1 (0.5 is the Soundscape as designed). Clamped; it glides over about four
   * seconds and acts on top of the Layer levels and Parameters, which keep the values set.
   * Unknown ids and non-finite values are ignored.
   */
  setMacro(id: MacroId, value: number): void;
  /**
   * Choose how much the engine may spend (ticket 10): `full` as designed, `reduced` for
   * low-powered devices (fewer pad voices, sparser texture, a shorter room). Never a jump:
   * the pads follow from their next chord change, the texture from its next cue, the room
   * from the next start after silence. Unknown values are ignored.
   */
  setQualityTier(tier: QualityTier): void;
  /**
   * Give the Pulse its recorded hits (ADR 0022), decoded by the app from the files
   * aura-studio's `tools/aura/beat-samples/` makes. Heard from the next hit; until then, and for any voice the bank
   * lacks, the Pulse synthesises its hits.
   */
  setBeatSamples(bank: BeatSampleBank): void;
  /**
   * Give the engine the current Preset's rendered noise bed, or null to go back to live noise
   * (ADR 0031). The reduced tier cross-fades to it; the full tier keeps synthesising.
   */
  setNoiseBed(bank: NoiseBedBank | null): void;
  /**
   * Give the recorded lanes their decoded sets (ADR 0025, ADR 0026), from the files
   * aura-studio's `tools/aura/recorded/` makes. A Soundscape's lanes are silent, its bed playing alone, until
   * their sets arrive.
   */
  setRecordedBank(bank: RecordedBank): void;
  /**
   * Give a piece without chunks (ADR 0027) its whole decoded recordings, by catalogue asset id:
   * tests. Imported pieces come in chunks, through `setPieceFetch`.
   */
  setPieceBank(bank: PieceBank): void;
  /**
   * How the engine gets a piece's recordings (ADR 0027): a function the app supplies that fetches
   * one encoded chunk's bytes (`files.json` URLs). The engine decodes only what the next segments
   * need and lets each go once played, so a piece is never held decoded whole.
   */
  setPieceFetch(fetch: PieceFetch): void;
  /**
   * A piece layer's level (0–1 through the level taper; 1 as designed) and mute, by manifest
   * layer id. Unknown ids are ignored; the setting lasts until the piece changes.
   */
  setPieceLayer(layerId: string, setting: Partial<PieceLayerSetting>): void;
  /**
   * The listener's master volume, 0–1 (1 at creation): loudness only, after the limiter, so
   * the sound's character and every guardrail are unchanged. A cubic taper (0.5 is about
   * −18 dB), gliding over a few tens of milliseconds. Clamped; non-finite values are ignored.
   */
  setVolume(volume: number): void;
  /**
   * Apply a preference bias from personalisation (handoff 4). Per dimension (intensity,
   * movement, brightness, density): a lean from −1 to +1, scaled by the Soundscape's
   * `personalisation.maxShift` for that direction and added to the listener's macros (it
   * glides like a macro change); and a narrowing from 0 to 1 that closes the dimension's
   * variation range around its centre, never below `EXPLORATION_FLOOR` (the walks carry on
   * inside it). Neutral (all 0) is the designed sound exactly. Values are clamped; non-finite
   * ones count as 0. The engine knows nothing of how the bias was learned.
   */
  setPreferenceBias(bias: PreferenceBias): void;
  /**
   * The Nature blender (ADR 0021): where the marker sits on the 3×3 grid (`x`, `y`, 0–1, cell
   * centres at 0, 0.5 and 1) and how loud nature is (`level`, 0–1 through the level taper), or
   * null for off. The four sources around the marker blend on equal-power curves; moving it
   * glides. Independent of the Mode and kept across Mode changes. Values are clamped; a blend
   * with a non-finite value is ignored.
   */
  setNature(blend: NatureBlend | null): void;
  getState(): EngineSnapshot;
  /**
   * Sample peak and RMS of the engine's actual output over its most recent
   * `OUTPUT_METER_FRAMES`, in dBFS (-Infinity for digital silence, and after dispose). Cheap
   * enough to poll on an animation frame; kept out of the snapshot so frame-rate reads never
   * go through React state.
   */
  getOutputLevel(): OutputLevel;
  /**
   * Silence everything within a few tens of milliseconds (a ramp, never a hard cut) and
   * release every node. Afterwards every call, including dispose, is a no-op. Does not
   * close the context, which the engine did not create.
   */
  dispose(): void;
}

/** The range a stop's fade-out is clamped to, seconds. */
export const STOP_FADE_SECONDS = { min: FADE_OUT_SECONDS, max: 120 } as const;
/** The wind-down reloads the modulation walks when their rate has moved this share. */
const RATE_RELOAD_STEP = 0.05;

export function createEngine(options: EngineOptions): Engine {
  return createEngineWithDrive(options, 1);
}

/**
 * Test-only entry point, deliberately not re-exported from `index.ts`: the same engine with a
 * linear gain `drive` in front of the master bus, so tests can push the bus far harder than
 * any Layer setting can (proving the safety limiter holds the Ceiling), and an optional
 * `probe` source connected into the mix bus beside the Layers, so tests can feed the bus
 * signals no Layer makes (proving the sub-sonic high-pass). `createEngine` is this with a
 * drive of 1 and no probe, so tests exercise the one code path the app uses.
 *
 * A `tap` node receives the pre-master mix (everything that enters the master bus), for
 * rendering a bed: with the master volume at 0 its output is silent and the tap is the only
 * sound. It is used by the bed render only (ADR 0031).
 */
export function createEngineWithDrive(
  {
    context,
    random = createRandomSource(randomSeed()),
    soundscapes = {},
    presets = [],
    modes = {},
    disableWorklets = false,
    natureRecordings: recordedNature = natureRecordings(),
    qualityTier = DEFAULT_QUALITY_TIER,
    noiseBed: initialNoiseBed = null,
  }: EngineOptions,
  drive: number,
  probe?: AudioNode,
  tap?: AudioNode,
): Engine {
  const selection = createPresetSelection(presets, soundscapes);
  let mode = DEFAULT_MODE;
  let selected: SelectedPreset = selection.defaultFor(mode);
  /** What the Layers read: the selected Soundscape, or the current Scene's version of it. */
  let soundscape = selected.soundscape;
  const bus = createMasterBus(context, drive, soundscape);
  probe?.connect(bus.input);
  const worklets = !disableWorklets && noiseWorkletAvailable(context);
  const clock = createControlClock(context);
  const harmony = createHarmonicCentre(random.fork('harmony'), soundscape);
  const modulation = createModulationBank(context, random.fork('modulation'), clock, soundscape);
  const director = createDirector(context, random.fork('director'), clock, harmony, soundscape);
  const space = createSpaceStage(
    context,
    random.fork('space-stage'),
    soundscape.space,
    !disableWorklets && reverbWorkletAvailable(context),
  );
  const nature = createNatureBus(context, random.fork('nature'), clock, worklets, recordedNature);
  nature.setTrims(modes[mode]?.natureTrimDb ?? {}, 0);
  /**
   * The scene the selected Preset plays: its own, or, for a Nature Soundscape (ticket 05), the
   * listener's blend at the scene's level once there is one.
   */
  const sceneFor = (preset: SelectedPreset): NatureScene | null => {
    if (!preset.nature) return null;
    const blend = nature.state().blend;
    if (!preset.blendMovesScene || !blend) return preset.nature;
    return { mix: natureWeights(blend.x, blend.y), level: preset.nature.level };
  };
  nature.setScene(sceneFor(selected), 0);
  const dry = new GainNode(context);
  // Dry mix and wet return meet in a fixed order (see mix.ts).
  // The sleep timer's wind-down gain, after the dry/wet sum (exactly 1 unless winding down).
  const windDownGain = new GainNode(context);
  windDownGain.connect(bus.input);
  // The bed render's pre-master tap (ADR 0031); the master volume can mute the main output.
  if (tap) windDownGain.connect(tap);
  // Nature sums in after the room: it has no sends, it is outdoors (ADR 0021).
  // Recorded lanes (ADR 0025, ADR 0026) sum in beside nature: they carry their own room.
  const recorded = createRecordedBus(context, random.fork('stems'), clock);
  recorded.setLanes(selected.recorded ?? [], 0);
  // A aura-studio piece (ADR 0027) sums in beside them: it carries its recordings' room.
  const piece = createManifestPlayer(context, random.fork('piece'), clock);
  piece.setPiece(selected.piece ?? null, 0);
  const returnNodes = connectSummed(
    context,
    [dry, space.output, nature.output, recorded.output, piece.output],
    windDownGain,
  );
  // Declared before the LayerBank: a Layer's dry() asks for the tier and the bed while the
  // bank is built.
  let tier: QualityTier = isQualityTier(qualityTier) ? qualityTier : DEFAULT_QUALITY_TIER;
  let noiseBed: NoiseBedBank | null = initialNoiseBed;
  const layers = createLayerBank(
    context,
    random,
    { dry, reverb: space.reverbInput, delay: space.delayInput },
    soundscape,
    {
      clock,
      harmony,
      modulation,
      director,
      worklets,
      quality: () => QUALITY_LIMITS[tier],
      beatSamples: () => beatSamples,
      // Only the Preset that declares this bed may play it (ADR 0031).
      noiseBed: () => (selected.noiseBed?.asset === noiseBed?.bed.preset ? noiseBed : null),
    },
    NEUTRAL_MACROS,
  );
  let macros = NEUTRAL_MACROS;
  /** The personalisation lean on the macros (handoff 4); neutral until one is applied. */
  let preference: PreferenceBias = NEUTRAL_PREFERENCE;
  /** The macros as applied to a Soundscape: the listener's, leaned by the preference. */
  const effectiveMacros = (target: Soundscape) => applyPreference(macros, preference, target);
  const movementFor = (target: Soundscape) => movementDepth(effectiveMacros(target), target);
  /** A Soundscape's variation ranges as the preference narrows them (itself when it doesn't). */
  let windDown = 0;
  /**
   * A Soundscape as heard now: its variation ranges and texture weights as the preference
   * personalises them, its high-cut and modulation rate as a wind-down takes them (itself
   * when neither applies).
   */
  const audible = (target: Soundscape) =>
    windDownSoundscape(personalise(target, preference), windDown);
  /** Glide everything the macros drive to the current macros and preference. */
  function applyMacros(): void {
    layers.setMacros(effectiveMacros(soundscape));
    director.setDensity(densityFor(soundscape));
    modulation.setDepth(movementFor(soundscape), MACRO.smoothingSeconds);
  }
  /** The current Preset's rendered noise bed, once the app has its first chunk (ADR 0031). */
  /** The Pulse's recorded hits (ADR 0022), once the app hands them over. */
  let beatSamples: BeatSampleBank | null = null;
  /** Whether the app has handed in decoded recordings (ADR 0025). */
  let hasRecordedBank = false;
  let volume = DEFAULT_VOLUME;
  let overrides: Overrides = { layerLevels: {}, parameters: {} };
  /** Context time the output is silent from (a stop's fade done); Infinity while playing. */
  let silentFrom = 0;
  /** Nothing is sounding: changes can apply at once, with nothing to glide. */
  const silentNow = () => !playing && context.currentTime >= silentFrom;
  /** The density macro as the director takes it, with the tier's event rate applied. */
  const densityFor = (target: Soundscape) => {
    const macro = densityMacro(effectiveMacros(target), target);
    return { ...macro, eventRate: macro.eventRate * QUALITY_LIMITS[tier].eventRate };
  };
  space.setQuality(QUALITY_LIMITS[tier]);
  director.setDensity(densityFor(soundscape));
  /** The Soundscape transition under way, if any (ticket 09). */
  let transition: { readonly startsAt: number; readonly endsAt: number } | null = null;
  let playing = false;
  let disposed = false;
  let conductor: Conductor | null = null;
  /** Conductors started while playing; each draws its own sub-stream. */
  let conductorLoads = 0;

  /**
   * Run the conductor for the current Mode, if it has Scenes. `fresh` (nothing playing):
   * the same sub-stream an engine created in this Mode would use, so the same Seed gives the
   * same evolution. A Scene changes only what can change without a jump: Layer levels and
   * Parameters are ramped here, the director and modulation follow the Scene's ranges and
   * weights from their next decisions, the Layers read it from their next Bloom, and the room
   * waits until silence. The harmonic centre is left alone: a Scene never moves the root.
   */
  function conduct(fresh: boolean, startAt?: number): void {
    conductor?.dispose();
    conductor = null;
    const modeDefinition = modes[mode];
    if (!modeDefinition) return;
    // A Preset with its own Scenes evolves through those, on the Mode's timing (ADR 0018).
    const definition = selected.scenes
      ? { ...modeDefinition, scenes: selected.scenes }
      : modeDefinition;
    if (definition.scenes.length === 0) return;
    conductor = createConductor({
      definition,
      base: selected.soundscape,
      random: random.fork(fresh ? 'conductor' : `conductor-${++conductorLoads}`),
      clock,
      now: () => context.currentTime,
      startAt,
      applySoundscape(next) {
        soundscape = next;
        director.load(audible(next), false);
        modulation.load(audible(next), false);
        // The macros reach as far as this Scene's Soundscape allows, and the master spectrum
        // follows its frequency profile, so a Scene that changes either is never half applied.
        // These glide over their own few seconds, not the Scene's ramp: no Scene changes its
        // modulation depth or frequency profile yet; one that does needs a ramp here.
        director.setDensity(densityFor(next));
        modulation.setDepth(movementFor(next), MACRO.smoothingSeconds);
        layers.adopt(audible(next));
        space.load(next.space);
        bus.follow(audible(next), false);
      },
      // The listener's overrides hold against Scenes.
      setLayerLevel: (layer, level) => {
        if (!(layer in overrides.layerLevels)) layers.setLevel(layer, level);
      },
      setParameter: (id, value) => {
        if (!(id in overrides.parameters)) layers.setParameter(id, value);
      },
      layerLevels: () => layers.levels(),
      parameters: () => layers.parameters(),
    });
  }
  conduct(true);

  /** Fade to silence over `fadeSeconds`, at the output as well as the Layers. */
  function stopOver(fadeSeconds: number): void {
    if (!playing) return;
    playing = false;
    silentFrom = context.currentTime + fadeSeconds;
    layers.stop(Math.max(0, fadeSeconds - MASTER_BUS_LATENCY_SECONDS));
    space.stop(Math.max(0, fadeSeconds - MASTER_BUS_LATENCY_SECONDS));
    nature.stop(Math.max(0, fadeSeconds - MASTER_BUS_LATENCY_SECONDS));
    recorded.stop(Math.max(0, fadeSeconds - MASTER_BUS_LATENCY_SECONDS));
    piece.stop(Math.max(0, fadeSeconds - MASTER_BUS_LATENCY_SECONDS));
    bus.silenceBy(context.currentTime + fadeSeconds);
  }

  // The sleep timer (ticket 11): a wind-down that ends in a stop. At its end the mix is at the
  // floor, so a short fade takes it to exact silence.
  const sleepTimer = createSleepTimer(() => stopOver(FADE_OUT_SECONDS));
  /** The rate scale the modulation bank last loaded, so the walks reload only on a real step. */
  let loadedRateScale = audible(soundscape).modulation.rateScale;
  clock.every(() => {
    if (disposed) return;
    const now = context.currentTime;
    const progress = sleepTimer.tick(now);
    if (progress === windDown) return;
    windDown = progress;
    piece.setWindDown(progress);
    nature.setWindDown(progress);
    const heard = audible(soundscape);
    // Each target glides over about one tick, so the fall is smooth between decisions.
    windDownGain.gain.setTargetAtTime(
      windDownTargets(progress, soundscape).gain,
      now,
      CONTROL_TICK_SECONDS / 3,
    );
    bus.follow(heard, false, CONTROL_TICK_SECONDS);
    const rate = heard.modulation.rateScale;
    if (Math.abs(rate - loadedRateScale) > RATE_RELOAD_STEP * loadedRateScale || progress === 0) {
      loadedRateScale = rate;
      modulation.load(heard, false);
    }
  });

  return {
    start() {
      if (disposed || playing) return;
      playing = true;
      silentFrom = Infinity;
      // After a finished wind-down: full level again (the output gate is still closed).
      if (windDown > 0 && !sleepTimer.state(context.currentTime)) {
        sleepTimer.reset();
        windDown = 0;
        windDownGain.gain.cancelScheduledValues(0);
        windDownGain.gain.setValueAtTime(1, context.currentTime);
        bus.follow(audible(soundscape), true);
        loadedRateScale = audible(soundscape).modulation.rateScale;
        modulation.load(audible(soundscape), false);
      }
      bus.open();
      layers.start();
      space.start();
      nature.start();
      recorded.start();
      piece.start();
    },
    stop(fadeSeconds) {
      const requested =
        fadeSeconds !== undefined && Number.isFinite(fadeSeconds)
          ? fadeSeconds
          : (modes[mode]?.stopFadeSeconds ?? FADE_OUT_SECONDS);
      // Silent at the output, not just at the layers, by the end of the fade.
      stopOver(Math.min(STOP_FADE_SECONDS.max, Math.max(STOP_FADE_SECONDS.min, requested)));
    },
    interrupt() {
      if (disposed || !playing) return;
      stopOver(0);
    },
    setSleepTimer(seconds, windDownSeconds) {
      if (!disposed) sleepTimer.set(seconds, context.currentTime, windDownSeconds);
    },
    extendSleepTimer(seconds) {
      if (!disposed) sleepTimer.extend(seconds, context.currentTime);
    },
    cancelSleepTimer() {
      sleepTimer.cancel();
    },
    setMode(next, presetId) {
      if (disposed || !isModeId(next)) return;
      const nextSelected =
        presetId === undefined ? selection.defaultFor(next) : selection.byId(next, presetId);
      if (!nextSelected) return;
      if (next === mode && nextSelected.presetId === selected.presetId) return;
      const sameSound =
        nextSelected.soundscape === selected.soundscape && modes[next] === modes[mode];
      const previous = mode;
      mode = next;
      selected = nextSelected;
      // Same data under another name (e.g. two Modes both neutral): nothing audible changes.
      if (sameSound) return;
      soundscape = selected.soundscape;
      // A new Soundscape: the listener's overrides were for the last one.
      overrides = { layerLevels: {}, parameters: {} };
      // Nothing playing: start the generative state afresh, as an engine created in this Mode
      // would (same Seed, same sound). Playing: carry on from where it is.
      const fresh = !playing;
      if (fresh) {
        harmony.load(soundscape, true);
        modulation.load(audible(soundscape), true);
        director.load(audible(soundscape), true);
        layers.load(audible(soundscape), true);
        transition = null;
      } else {
        // A transition (ticket 09): the root stays if it can, the pads voice-lead into the
        // new vocabulary, every other Layer cross-fades into a new Bloom, and levels,
        // Parameters, macro reach and the master spectrum glide, all over the same time.
        const seconds = transitionSeconds(modes[previous], modes[next]);
        harmony.transition(soundscape);
        modulation.load(audible(soundscape), false);
        const chordAt = director.transition(audible(soundscape), seconds);
        layers.transition(audible(soundscape), seconds);
        const now = context.currentTime;
        transition = { startsAt: now, endsAt: Math.max(now, chordAt) + seconds };
      }
      director.setDensity(densityFor(soundscape));
      modulation.setDepth(movementFor(soundscape), MACRO.smoothingSeconds);
      // The preference lean is scaled by this Soundscape's own caps.
      layers.setMacros(effectiveMacros(soundscape));
      space.load(soundscape.space);
      bus.follow(audible(soundscape), fresh, transitionSeconds(modes[previous], modes[next]));
      nature.setTrims(
        modes[next]?.natureTrimDb ?? {},
        fresh ? 0 : transitionSeconds(modes[previous], modes[next]),
      );
      // A nature Soundscape's own scene, or the listener's blend again (ADR 0024).
      nature.setScene(
        sceneFor(selected),
        fresh ? 0 : transitionSeconds(modes[previous], modes[next]),
      );
      recorded.setLanes(
        selected.recorded ?? [],
        fresh ? 0 : transitionSeconds(modes[previous], modes[next]),
      );
      piece.setPiece(
        selected.piece ?? null,
        fresh ? 0 : transitionSeconds(modes[previous], modes[next]),
      );
      // A transition's conductor waits for it to end: its first Scene must not cut short the
      // transition's glides of levels, Parameters and the master spectrum.
      conduct(fresh, transition?.endsAt);
    },
    setLayerLevel(layer, level) {
      if (disposed || !isLayerId(layer) || !Number.isFinite(level)) return;
      // Nothing sounding: at once, so a Layer muted before play is silent from the first
      // sample rather than gliding down while the sound fades in.
      layers.setLevel(layer, level, silentNow() ? 0 : undefined);
      overrides = {
        ...overrides,
        layerLevels: { ...overrides.layerLevels, [layer]: layers.levels()[layer] },
      };
    },
    setParameter(id, value) {
      const target = parseParameterId(id);
      if (disposed || !target || !Number.isFinite(value)) return;
      layers.setParameter(target.id, value, silentNow() ? 0 : undefined);
      overrides = {
        ...overrides,
        parameters: { ...overrides.parameters, [target.id]: layers.parameters()[target.id] },
      };
    },
    resetOverrides() {
      if (disposed) return;
      const designed = soundscape.layers;
      for (const layer of Object.keys(overrides.layerLevels) as LayerId[]) {
        layers.setLevel(layer, designed.levels[layer]);
      }
      for (const id of Object.keys(overrides.parameters) as ParameterId[]) {
        layers.setParameter(id, designed.parameters[id]);
      }
      overrides = { layerLevels: {}, parameters: {} };
    },
    setBeatSamples(bank) {
      if (disposed) return;
      beatSamples = bank;
    },
    setNoiseBed(bank) {
      if (disposed) return;
      noiseBed = bank;
      // A bed arriving while playing takes over now; the Layer cross-fades.
      if (playing) layers.qualityChanged(1);
    },
    setRecordedBank(bank) {
      if (disposed) return;
      hasRecordedBank = bank.size > 0;
      recorded.setBank(bank);
    },
    setPieceBank(bank) {
      if (disposed) return;
      piece.setBank(bank);
    },
    setPieceFetch(fetch) {
      if (disposed) return;
      piece.setFetch(fetch);
      nature.setFetch(fetch);
    },
    setPieceLayer(layerId, setting) {
      if (disposed) return;
      piece.setLayer(layerId, setting);
    },
    setQualityTier(next) {
      if (disposed || !isQualityTier(next) || next === tier) return;
      tier = next;
      space.setQuality(QUALITY_LIMITS[tier]);
      layers.qualityChanged(MACRO.smoothingSeconds);
      director.setDensity(densityFor(soundscape));
    },
    setVolume(next) {
      if (disposed || !Number.isFinite(next)) return;
      volume = Math.min(1, Math.max(0, next));
      // Nothing sounding: the next start begins at the new volume, without a glide into it.
      bus.setVolume(volume, context.currentTime >= silentFrom);
    },
    setMacro(id, value) {
      const clamped = clampToRange(MACRO, value);
      if (disposed || !isMacroId(id) || clamped === null) return;
      macros = { ...macros, [id]: clamped };
      applyMacros();
    },
    setPreferenceBias(bias) {
      if (disposed) return;
      // Clamped; a non-finite value (a corrupt profile) counts as no preference at all.
      const next = clampPreference(bias);
      // What personalisation changes beyond the macros: variation ranges and texture weights.
      const shaped = (b: PreferenceBias) => {
        const { variation, texture } = personalise(soundscape, b);
        return JSON.stringify([variation, texture]);
      };
      const reshaped = shaped(next) !== shaped(preference);
      preference = next;
      applyMacros();
      if (reshaped) {
        // The walks carry on inside the new ranges; cues use the new texture weights from the
        // next decision; the Layers read them (noise colours) from their next Bloom.
        const heard = audible(soundscape);
        modulation.load(heard, false);
        director.load(heard, false);
        layers.adopt(heard);
      }
    },
    setNature(blend) {
      if (disposed) return;
      nature.set(blend, silentNow());
      // In a Nature Soundscape the blender moves the Soundscape itself.
      if (selected.blendMovesScene) nature.setScene(sceneFor(selected), BLEND_GLIDE_SECONDS);
    },
    getState() {
      const transitionState = () => {
        const now = context.currentTime;
        if (!transition || now >= transition.endsAt) return null;
        const { startsAt, endsAt } = transition;
        return { startsAt, endsAt, progress: (now - startsAt) / (endsAt - startsAt) };
      };
      return {
        playing,
        worklets: worklets ? 'active' : 'fallback',
        qualityTier: tier,
        reverb: space.reverbKind(),
        beatSamples: beatSamples ? 'recorded' : 'synthesised',
        noiseSource: layers.dry('organic-noise') ? 'bed' : 'live',
        seed: random.seed,
        mode,
        preset: selected.presetId,
        volume,
        overrides,
        observed: {
          limiterReductionDb: bus.limiterReductionDb(),
          volume: bus.heardVolume(),
          layerLevels: layers.heardLevels(),
        },
        silentAt: playing || !Number.isFinite(silentFrom) || silentFrom === 0 ? null : silentFrom,
        soundscape,
        scene: conductor?.state() ?? null,
        sleepTimer: sleepTimer.state(context.currentTime),
        windDown,
        layerLevels: layers.levels(),
        parameters: layers.parameters(),
        harmony: {
          rootHz: harmony.rootHz,
          chord: chordState(director.chordAt(context.currentTime)),
        },
        movement: modulation.movement(),
        activity: layers.activity(),
        events: layers.events(),
        macros,
        preferenceBias: preference,
        appliedMacros: effectiveMacros(soundscape),
        transition: transitionState(),
        nature: nature.state(),
        recorded: { ...recorded.state(), hasBank: hasRecordedBank },
        piece: piece.state(),
      };
    },
    getOutputLevel() {
      return bus.level();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      playing = false;
      conductor?.dispose();
      layers.dispose(DISPOSE_FADE_SECONDS);
      space.stop(DISPOSE_FADE_SECONDS);
      space.dispose(DISPOSE_FADE_SECONDS);
      nature.dispose(DISPOSE_FADE_SECONDS);
      recorded.dispose(DISPOSE_FADE_SECONDS);
      piece.dispose(DISPOSE_FADE_SECONDS);
      modulation.dispose(DISPOSE_FADE_SECONDS);
      clock.dispose();
      bus.dispose();
      afterAudioTime(context, DISPOSE_FADE_SECONDS, () => {
        for (const node of [dry, ...returnNodes, windDownGain]) node.disconnect();
      });
    },
  };
}

function chordState(chord: Chord): EngineSnapshot['harmony']['chord'] {
  return {
    index: chord.index,
    rootHz: chord.rootHz,
    tonesHz: chord.tones.map(({ frequencyHz }) => frequencyHz),
    since: chord.at,
  };
}
