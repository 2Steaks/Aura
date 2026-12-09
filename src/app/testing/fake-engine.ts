/**
 * A recording engine for UI tests (handoff 5). It implements the real facade by delegating to
 * a real engine on an OfflineAudioContext that is never rendered: no sound, no time passing,
 * but every snapshot field is the engine's own. On top it records every call, and lets a test
 * push snapshot fields (a sleep timer near its end, a transition in progress) that would
 * otherwise need minutes of audio time.
 *
 * Delegating rather than re-implementing means the fake cannot drift from the facade's shape
 * or clamping; `fake-engine.test.ts` runs one scenario against both to keep it that way.
 */
import {
  createEngine,
  createRandomSource,
  PRESETS,
  MODE_DEFINITIONS,
  type Engine,
  type EngineSnapshot,
  type ModePreset,
  type OutputLevel,
} from '../../engine/index.ts';

export interface RecordedCall {
  readonly method: keyof Engine;
  readonly args: readonly unknown[];
}

export interface FakeEngine extends Engine {
  readonly calls: readonly RecordedCall[];
  /** The calls made to one method, as their argument lists. */
  callsTo(method: keyof Engine): readonly (readonly unknown[])[];
  /** Override snapshot fields until the next push (an empty push clears them). */
  push(fields: Partial<EngineSnapshot>): void;
  /** Override the output level the UI reads. */
  pushOutputLevel(level: OutputLevel): void;
}

const SAMPLE_RATE = 48_000;

/** The real engine the fake wraps: on a silent context, with the app's library. */
export function createSilentEngine(seed: number, presets: readonly ModePreset[] = PRESETS): Engine {
  // One second long, never rendered: the context's clock stays at 0.
  const context = new OfflineAudioContext(2, SAMPLE_RATE, SAMPLE_RATE);
  return createEngine({
    context,
    random: createRandomSource(seed),
    presets,
    modes: MODE_DEFINITIONS,
  });
}

export function createFakeEngine(seed = 1, presets: readonly ModePreset[] = PRESETS): FakeEngine {
  const real = createSilentEngine(seed, presets);
  const calls: RecordedCall[] = [];
  let overrides: Partial<EngineSnapshot> = {};
  let level: OutputLevel | null = null;

  const record =
    <M extends keyof Engine>(method: M) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
      (real[method] as (...each: unknown[]) => unknown)(...args);
    };

  return {
    start: record('start'),
    stop: record('stop'),
    interrupt: record('interrupt'),
    setSleepTimer: record('setSleepTimer'),
    extendSleepTimer: record('extendSleepTimer'),
    cancelSleepTimer: record('cancelSleepTimer'),
    setMode: record('setMode'),
    setLayerLevel: record('setLayerLevel'),
    setParameter: record('setParameter'),
    setMacro: record('setMacro'),
    setQualityTier: record('setQualityTier'),
    setBeatSamples: record('setBeatSamples'),
    setNoiseBed: record('setNoiseBed'),
    setVolume: record('setVolume'),
    setPreferenceBias: record('setPreferenceBias'),
    setNature: record('setNature'),
    setRecordedBank: record('setRecordedBank'),
    setPieceBank: record('setPieceBank'),
    setPieceLayer: record('setPieceLayer'),
    setRecordingFetch: record('setRecordingFetch'),
    resetOverrides: record('resetOverrides'),
    dispose: record('dispose'),
    getState: () => ({ ...real.getState(), ...overrides }),
    getOutputLevel: () => level ?? real.getOutputLevel(),
    calls,
    callsTo: (method) => calls.filter((each) => each.method === method).map((each) => each.args),
    push(fields) {
      overrides = fields;
    },
    pushOutputLevel(next) {
      level = next;
    },
  };
}
