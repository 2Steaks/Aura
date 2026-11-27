import { afterAudioTime } from './audio-clock.ts';
import { createControlClock } from './clock/control-clock.ts';
import { createDirector, type Chord } from './director/director.ts';
import { createHarmonicCentre } from './harmony/harmonic-centre.ts';
import { createModulationBank, type MovementState } from './modulation/modulation-bank.ts';
import { FADE_OUT_SECONDS } from './fade-envelope.ts';
import { createLayerBank } from './layers/layer-bank.ts';
import type { LayerId, ParameterId } from './layers/registry.ts';
import {
  createMasterBus,
  DISPOSE_FADE_SECONDS,
  MASTER_BUS_LATENCY_SECONDS,
  type OutputLevel,
} from './master-bus.ts';
import { connectSummed } from './mix.ts';
import { DEFAULT_MODE, isModeId, MODE_IDS, type ModeId } from './modes/mode.ts';
import { createRandomSource, randomSeed, type RandomSource } from './random/random-source.ts';
import type { Soundscape, SoundscapeInput } from './soundscape/soundscape.ts';
import { validateSoundscape } from './soundscape/validate.ts';
import { createSpaceStage } from './space/space-stage.ts';
import { noiseWorkletAvailable } from './noise/noise-source.ts';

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
   * Use native fallbacks even if the engine's AudioWorklet modules are loaded (tests of the
   * fallback path). Default false: worklets are used whenever `loadEngineWorklets` has loaded
   * them on this context (ADR 0008).
   */
  disableWorklets?: boolean;
}

/** Read-only, serialisable view of the engine's state. */
export interface EngineSnapshot {
  readonly playing: boolean;
  /** Whether AudioWorklet DSP is in use, or the native fallbacks (ADR 0008). */
  readonly worklets: 'active' | 'fallback';
  /** The Seed of the engine's Random source: with the same calls, the same sound again. */
  readonly seed: number;
  readonly mode: ModeId;
  /** The loaded Soundscape, as validated: what the Layers actually read. */
  readonly soundscape: Soundscape;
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
   * Texture events: sounding now (at most 4), built and waiting for their start (cued up to
   * 5 s ahead), and the AudioNodes both hold. Each event's nodes are released when it ends,
   * so over a long session these stay small.
   */
  readonly events: { readonly active: number; readonly scheduled: number; readonly nodes: number };
}

export interface Engine {
  /** Begin playback with a fade-in. No-op if already playing. */
  start(): void;
  /** Fade out to silence, then release the sound sources. No-op if not playing. */
  stop(): void;
  /**
   * Select a Mode, loading its Soundscape: Layer levels and Parameters glide to its starting
   * values, and its harmonic content is heard from the next start. (A crossfade between
   * Soundscapes while playing comes with audio-engine ticket 09.) Unknown values (e.g. from a
   * stale preset) are ignored.
   */
  setMode(mode: ModeId): void;
  /** Set a Layer's level, 0–1. Out-of-range values are clamped; the change is smoothed. */
  setLayerLevel(layer: LayerId, level: number): void;
  /** Set a Parameter. Clamped to its safe range; the change is smoothed. */
  setParameter(id: ParameterId, value: number): void;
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
 */
export function createEngineWithDrive(
  {
    context,
    random = createRandomSource(randomSeed()),
    soundscapes = {},
    disableWorklets = false,
  }: EngineOptions,
  drive: number,
  probe?: AudioNode,
): Engine {
  const neutral = validateSoundscape();
  const soundscapeFor = new Map(
    MODE_IDS.map((each) => {
      const input = soundscapes[each];
      return [each, input ? validateSoundscape(input) : neutral] as const;
    }),
  );
  let mode = DEFAULT_MODE;
  let soundscape = soundscapeFor.get(mode) ?? neutral;
  const bus = createMasterBus(context, drive);
  probe?.connect(bus.input);
  const worklets = !disableWorklets && noiseWorkletAvailable(context);
  const clock = createControlClock(context);
  const harmony = createHarmonicCentre(random.fork('harmony'), soundscape);
  const modulation = createModulationBank(context, random.fork('modulation'), clock, soundscape);
  const director = createDirector(context, random.fork('director'), clock, harmony, soundscape);
  const space = createSpaceStage(context, random.fork('space-stage'), soundscape.space);
  const dry = new GainNode(context);
  // Dry mix and wet return meet in a fixed order (see mix.ts).
  const returnNodes = connectSummed(context, [dry, space.output], bus.input);
  const layers = createLayerBank(
    context,
    random,
    { dry, reverb: space.reverbInput, delay: space.delayInput },
    soundscape,
    { harmony, modulation, director, worklets },
  );
  let playing = false;
  let disposed = false;

  return {
    start() {
      if (disposed || playing) return;
      playing = true;
      bus.open();
      layers.start();
      space.start();
    },
    stop() {
      if (!playing) return;
      playing = false;
      // Silent at the output, not just at the layers, within the documented fade-out time.
      layers.stop(FADE_OUT_SECONDS - MASTER_BUS_LATENCY_SECONDS);
      space.stop(FADE_OUT_SECONDS - MASTER_BUS_LATENCY_SECONDS);
      bus.silenceBy(context.currentTime + FADE_OUT_SECONDS);
    },
    setMode(next) {
      if (disposed || !isModeId(next) || next === mode) return;
      mode = next;
      const nextSoundscape = soundscapeFor.get(next) ?? neutral;
      if (nextSoundscape === soundscape) return;
      soundscape = nextSoundscape;
      // Nothing playing: start the generative state afresh, as an engine created in this Mode
      // would (same Seed, same sound). Playing: carry on from where it is.
      const fresh = !playing;
      harmony.load(soundscape, fresh);
      modulation.load(soundscape, fresh);
      director.load(soundscape, fresh);
      layers.load(soundscape, fresh);
      space.load(soundscape.space);
    },
    setLayerLevel(layer, level) {
      if (!disposed) layers.setLevel(layer, level);
    },
    setParameter(id, value) {
      if (!disposed) layers.setParameter(id, value);
    },
    getState() {
      return {
        playing,
        worklets: worklets ? 'active' : 'fallback',
        seed: random.seed,
        mode,
        soundscape,
        layerLevels: layers.levels(),
        parameters: layers.parameters(),
        harmony: {
          rootHz: harmony.rootHz,
          chord: chordState(director.chordAt(context.currentTime)),
        },
        movement: modulation.movement(),
        activity: layers.activity(),
        events: layers.events(),
      };
    },
    getOutputLevel() {
      return bus.level();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      playing = false;
      layers.dispose(DISPOSE_FADE_SECONDS);
      space.stop(DISPOSE_FADE_SECONDS);
      space.dispose(DISPOSE_FADE_SECONDS);
      modulation.dispose(DISPOSE_FADE_SECONDS);
      clock.dispose();
      bus.dispose();
      afterAudioTime(context, DISPOSE_FADE_SECONDS, () => {
        for (const node of [dry, ...returnNodes]) node.disconnect();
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
