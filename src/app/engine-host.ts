/**
 * The UI's engine host (handoff 5): the one place the UI reaches the engine. It owns the audio
 * context's lifecycle (unlocking it inside the first tap), creates the engine once the context
 * is ready, and hands the UI the engine's own snapshot through `subscribe`/`getState`, the
 * shape `useSyncExternalStore` wants. The UI never constructs a context or an engine: the
 * production host (liveEngine.ts) and the tests' host differ only in the factories given here.
 *
 * Calls made before the first start (choosing a Mode, moving a control) are kept, the latest
 * per control, and applied to the engine when it is created, so the first start sounds as
 * the listener set it up.
 */
import {
  FADE_OUT_SECONDS,
  type Engine,
  type EngineSnapshot,
  type LayerId,
  type MacroId,
  type ModeId,
  type OutputLevel,
  type ParameterId,
  type PreferenceBias,
  type QualityTier,
} from '../engine/index.ts';

/**
 * What can stand between the listener and sound, each mapped to a calm message by the UI:
 * no Web Audio at all; the browser hasn't allowed sound yet (a tap is needed); the system
 * paused it (a call, another app, the device locking); or the engine failed to start.
 */
export type AudioProblem = 'unsupported' | 'blocked' | 'interrupted' | 'failed';

export interface HostState {
  /** The engine's snapshot, or null before the first start (no context exists yet). */
  readonly engine: EngineSnapshot | null;
  readonly problem: AudioProblem | null;
  /** Between a start and the engine being ready (the worklet module loading). */
  readonly starting: boolean;
}

/** The parts of an audio context the host needs: real in the app, a stand-in in UI tests. */
export interface HostContext {
  readonly state: string;
  resume(): Promise<void>;
}

export interface EngineHostOptions<C extends HostContext> {
  /** Create the context. Called inside the first tap; may throw where Web Audio is missing. */
  openContext(): C;
  /** Load what the engine needs on the context (its worklet module). */
  prepare(context: C): Promise<void>;
  /** Create an engine on the context; `seed` null draws a fresh one. */
  createEngine(context: C, seed: number | null): Engine;
  /** A start still not running after this long is reported as blocked. */
  blockedAfterMs?: number;
  /** How often the snapshot is re-read while an engine exists (timers, Scenes, transitions). */
  pollMs?: number;
}

export interface EngineHost {
  getState(): HostState;
  subscribe(listener: () => void): () => void;
  /** Unlock audio if needed and start. Must be called directly from the tap. */
  start(): void;
  /** Stop with the engine's fade-out (the Mode's own, unless given). */
  stop(fadeSeconds?: number): void;
  setMode(mode: ModeId, presetId?: string): void;
  setMacro(id: MacroId, value: number): void;
  setLayerLevel(layer: LayerId, level: number): void;
  setParameter(id: ParameterId, value: number): void;
  /** Hand the listener's Layer levels and Parameters back to the design. */
  resetOverrides(): void;
  setPreferenceBias(bias: PreferenceBias): void;
  setQualityTier(tier: QualityTier): void;
  setVolume(volume: number): void;
  setSleepTimer(seconds: number, windDownSeconds?: number): void;
  extendSleepTimer(seconds: number): void;
  cancelSleepTimer(): void;
  /**
   * Play from `seed` instead: the engine playing fades out while a new one fades in, set up
   * by `configure` first (a favourite's Mode, macros and bias). Before the first start, the
   * first engine uses it. Must be called from a tap, like start.
   */
  reseed(seed: number, configure?: (engine: Engine) => void): void;
  /** The actual output level, or null before the first start. Cheap: for animation frames. */
  outputLevel(): OutputLevel | null;
  /** The engine itself, for the developer view only. */
  engine(): Engine | null;
  /** Stop polling and release the engine (the context is left to its owner). */
  dispose(): void;
}

export const BLOCKED_AFTER_MS = 1500;
export const POLL_MS = 250;

export function createEngineHost<C extends HostContext>(options: EngineHostOptions<C>): EngineHost {
  const blockedAfterMs = options.blockedAfterMs ?? BLOCKED_AFTER_MS;
  const pollMs = options.pollMs ?? POLL_MS;
  const listeners = new Set<() => void>();
  /** Calls before the engine exists, keyed by control so only the latest is kept. */
  const pending = new Map<string, (engine: Engine) => void>();
  let context: C | null = null;
  let engine: Engine | null = null;
  let ready: Promise<void> | null = null;
  let nextSeed: number | null = null;
  let problem: AudioProblem | null = null;
  let starting = false;
  /** A resume asked for and not yet settled: the context is expected to be suspended. */
  let resuming = false;
  /** The context has been seen running since the last start. */
  let ranSinceStart = false;
  let poll: ReturnType<typeof setInterval> | null = null;
  let state: HostState = { engine: null, problem: null, starting: false };

  function refresh(): void {
    // The system pausing a playing context is the one problem found by looking, not by a call.
    // A context that never ran since the start was held back, not paused: that is `blocked`.
    if (context?.state === 'running') ranSinceStart = true;
    const paused = context?.state === 'suspended' || context?.state === 'interrupted';
    if (engine?.getState().playing && paused && ranSinceStart && problem === null && !resuming) {
      problem = 'interrupted';
    }
    state = { engine: engine?.getState() ?? null, problem, starting };
    for (const listener of listeners) listener();
  }

  function startPolling(): void {
    poll ??= setInterval(refresh, pollMs);
  }

  function makeEngine(audio: C): Engine {
    const seed = nextSeed;
    nextSeed = null;
    const made = options.createEngine(audio, seed);
    for (const apply of pending.values()) apply(made);
    pending.clear();
    return made;
  }

  /** Apply now, or keep for the engine to come. */
  function call(key: string, apply: (engine: Engine) => void): void {
    if (engine) {
      apply(engine);
    } else {
      pending.delete(key);
      pending.set(key, apply);
    }
    refresh();
  }

  function unlock(): Promise<void> {
    if (!context) context = options.openContext();
    // Synchronously, inside the gesture: iOS only lets audio start from within it.
    if (context.state !== 'running') {
      resuming = true;
      context
        .resume()
        .catch(() => {
          problem = 'blocked';
        })
        .finally(() => {
          resuming = false;
          refresh();
        });
    }
    const audio = context;
    ready ??= options.prepare(audio).then(() => {
      engine = makeEngine(audio);
      startPolling();
    });
    return ready;
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      problem = null;
      ranSinceStart = false;
      starting = true;
      let unlocked: Promise<void>;
      try {
        unlocked = unlock();
      } catch {
        starting = false;
        problem = 'unsupported';
        refresh();
        return;
      }
      // Already running at the tap: a later suspension is the system's, not the browser's.
      if (context?.state === 'running') ranSinceStart = true;
      refresh();
      const audio = context;
      setTimeout(() => {
        if (audio && audio.state !== 'running' && !ranSinceStart && problem === null) {
          problem = 'blocked';
          refresh();
        }
      }, blockedAfterMs);
      unlocked
        .then(() => {
          engine?.start();
        })
        .catch(() => {
          problem = 'failed';
        })
        .finally(() => {
          starting = false;
          refresh();
        });
    },
    stop(fadeSeconds) {
      if (fadeSeconds === undefined) engine?.stop();
      else engine?.stop(fadeSeconds);
      problem = null;
      refresh();
    },
    setMode: (mode, presetId) =>
      call('mode', (each) =>
        presetId === undefined ? each.setMode(mode) : each.setMode(mode, presetId),
      ),
    setMacro: (id, value) => call(`macro:${id}`, (each) => each.setMacro(id, value)),
    setLayerLevel: (layer, level) =>
      call(`layer:${layer}`, (each) => each.setLayerLevel(layer, level)),
    setParameter: (id, value) => call(`parameter:${id}`, (each) => each.setParameter(id, value)),
    setPreferenceBias: (bias) => call('bias', (each) => each.setPreferenceBias(bias)),
    resetOverrides: () => {
      // Pending overrides for an engine not yet made are simply dropped.
      for (const key of [...pending.keys()]) {
        if (key.startsWith('layer:') || key.startsWith('parameter:')) pending.delete(key);
      }
      if (engine) engine.resetOverrides();
      refresh();
    },
    setQualityTier: (tier) => call('tier', (each) => each.setQualityTier(tier)),
    setVolume: (volume) => call('volume', (each) => each.setVolume(volume)),
    setSleepTimer: (seconds, windDownSeconds) =>
      call('sleep', (each) =>
        windDownSeconds === undefined
          ? each.setSleepTimer(seconds)
          : each.setSleepTimer(seconds, windDownSeconds),
      ),
    extendSleepTimer: (seconds) => call('sleep-extend', (each) => each.extendSleepTimer(seconds)),
    cancelSleepTimer: () => {
      pending.delete('sleep');
      pending.delete('sleep-extend');
      if (engine) engine.cancelSleepTimer();
      refresh();
    },
    reseed(seed, configure) {
      nextSeed = seed >>> 0;
      if (!context || !engine) {
        if (configure) pending.set('configure', configure);
        refresh();
        return;
      }
      const old = engine;
      const wasPlaying = old.getState().playing;
      // The short fade, whatever the Mode's own stop fade: a cross-fade, not an ending.
      old.stop(FADE_OUT_SECONDS);
      setTimeout(() => old.dispose(), (FADE_OUT_SECONDS + 0.2) * 1000);
      engine = makeEngine(context);
      configure?.(engine);
      if (wasPlaying) engine.start();
      refresh();
    },
    outputLevel: () => engine?.getOutputLevel() ?? null,
    engine: () => engine,
    dispose() {
      if (poll) clearInterval(poll);
      poll = null;
      engine?.dispose();
      engine = null;
      listeners.clear();
    },
  };
}
