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
  type NatureBlend,
  type NoiseBedBank,
  type OutputLevel,
  type ParameterId,
  type PieceLayerSetting,
  type PreferenceBias,
  type QualityTier,
} from '../engine/index.ts';
import { NO_SIGNALS, type PlatformSignals } from './platform-signals.ts';

/**
 * What can stand between the listener and sound, each mapped to a calm message by the UI:
 * no Web Audio at all; the browser hasn't allowed sound yet (a tap is needed); the system
 * paused it (a call, another app, the device locking); or the engine failed to start.
 */
export type AudioProblem = 'unsupported' | 'blocked' | 'interrupted' | 'failed';

/**
 * What the listener is hearing (handoff 6): the one state the UI renders playback from.
 * - `idle`: nothing started yet; `starting`: unlocking and fading in;
 * - `playing`; `pausing`: the stop's fade-out; `paused`;
 * - `interrupted`: the browser or system stopped the sound, and a tap resumes it;
 * - `device-changed`: paused because the output device changed (local-first ticket 08);
 * - `unavailable`: no Web Audio, or the engine couldn't start.
 */
export type PlaybackState =
  | 'idle'
  | 'starting'
  | 'playing'
  | 'pausing'
  | 'paused'
  | 'interrupted'
  | 'device-changed'
  | 'unavailable';

export interface HostState {
  /** The engine's snapshot, or null before the first start (no context exists yet). */
  readonly engine: EngineSnapshot | null;
  readonly problem: AudioProblem | null;
  /** Between a start and the engine being ready (the worklet module loading). */
  readonly starting: boolean;
  readonly playback: PlaybackState;
  /**
   * The sleep timer's end on the wall clock (ms), or null. Kept outside the audio clock, which
   * stops while a page is frozen: if the page wakes after it, playback ends there and then,
   * and the session is recorded as ending at the deadline.
   */
  readonly sleepDeadline: number | null;
  /** The live audio context's own state (`running`, `suspended`…), or null before the first tap. */
  readonly contextState: string | null;
}

/** The parts of an audio context the host needs: real in the app, a stand-in in UI tests. */
export interface HostContext {
  readonly state: string;
  /** The context's clock, seconds (absent on test stand-ins: fades count as finished). */
  readonly currentTime?: number;
  resume(): Promise<void>;
  /** Suspend to save power while nothing sounds (absent on test stand-ins). */
  suspend?(): Promise<void>;
}

export interface EngineHostOptions<C extends HostContext> {
  /** Create the context. Called inside the first tap; may throw where Web Audio is missing. */
  openContext(): C;
  /** Load what the engine needs on the context (its worklet module). */
  prepare(context: C): Promise<void>;
  /** Create an engine on the context; `seed` null draws a fresh one. */
  createEngine(context: C, seed: number | null): Engine;
  /** Load the current Preset's rendered noise bed for phones (ADR 0031), or null if it has none. */
  loadNoiseBed?(context: C, presetId: string | undefined): Promise<NoiseBedBank | null>;
  /** A start still not running after this long is reported as blocked. */
  blockedAfterMs?: number;
  /** How often the snapshot is re-read while an engine exists (timers, Scenes, transitions). */
  pollMs?: number;
  /** Device changes, lock-screen controls and other tabs (none by default). */
  signals?: PlatformSignals;
  /** Wall-clock time, ms (for the sleep deadline). */
  now?: () => number;
  /** What the lock screen shows for a snapshot: a title, and the artist line. */
  describe?: (snapshot: EngineSnapshot) => { title: string; artist: string };
  /**
   * Whether the lock screen's play may resume the engine's Preset: only a Soundscape the
   * listener chose (nothing plays unchosen, 2026-12-07). Default: always.
   */
  resumable?: (preset: string | null) => boolean;
}

/**
 * What happens when the output device changes while playing (ADR 0016): `pause` fades to the
 * `device-changed` state, so unplugged headphones never become a loud phone speaker in public;
 * `continue` carries on.
 */
export type DevicePolicy = 'pause' | 'continue';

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
  /** The Nature blender (ADR 0021): the marker and level, or null for off. */
  setNature(blend: NatureBlend | null): void;
  /** A aura-studio piece's layer (ADR 0027): its level and mute, by manifest layer id. */
  setPieceLayer(layerId: string, setting: Partial<PieceLayerSetting>): void;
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
  /** What a change of output device does while playing. */
  setDevicePolicy(policy: DevicePolicy): void;
  /** Stop polling and release the engine (the context is left to its owner). */
  dispose(): void;
}

/** A device change, another tab, or the lock screen pausing: the short fade, not the Mode's. */
const SIGNALLED_FADE_SECONDS = FADE_OUT_SECONDS;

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
  let state: HostState = {
    engine: null,
    problem: null,
    starting: false,
    playback: 'idle',
    sleepDeadline: null,
    contextState: null,
  };
  const now = options.now ?? (() => Date.now());
  let sleepDeadline: number | null = null;
  /** A suspend asked for after a stop: not to be mistaken for an interruption. */
  let suspended = false;
  const signals = options.signals ?? NO_SIGNALS;
  let devicePolicy: DevicePolicy = 'pause';
  /** Paused by a change of output device, until the next start. */
  let deviceChanged = false;
  /** This tab, to tell its own messages from other tabs'. */
  const tab = `tab-${Math.random().toString(36).slice(2)}-${Date.now()}`;

  function playbackFrom(snapshot: EngineSnapshot | null): PlaybackState {
    if (problem === 'unsupported' || problem === 'failed') return 'unavailable';
    if (problem === 'blocked' || problem === 'interrupted') return 'interrupted';
    if (starting) return 'starting';
    // Still resuming: the engine has started, but the context isn't running yet.
    if (snapshot?.playing && resuming) return 'starting';
    if (deviceChanged && !snapshot?.playing) return 'device-changed';
    if (!snapshot) return 'idle';
    if (snapshot.playing) return 'playing';
    const now = context?.currentTime;
    return snapshot.silentAt !== null && now !== undefined && now < snapshot.silentAt
      ? 'pausing'
      : 'paused';
  }

  function refresh(): void {
    // The system pausing a playing context is the one problem found by looking, not by a call.
    // A context that never ran since the start was held back, not paused: that is `blocked`.
    if (context?.state === 'running') ranSinceStart = true;
    const paused = context?.state === 'suspended' || context?.state === 'interrupted';
    if (engine?.getState().playing && paused && ranSinceStart && problem === null && !resuming) {
      problem = 'interrupted';
      // Silence at this frozen moment, so the resume fades in rather than jumping back.
      engine.interrupt();
    }
    // A sleep timer that ran out while the page was frozen: end now, with the short fade.
    if (sleepDeadline !== null && now() >= sleepDeadline && engine?.getState().playing) {
      engine.stop(SIGNALLED_FADE_SECONDS);
    }
    // (The deadline stays in the state after the sound stops, for the session to read; the
    // next start clears it.)
    let snapshot = engine?.getState() ?? null;
    const playback = playbackFrom(snapshot);
    // Idle: once a stop's fade has finished, suspend the context to save power.
    if (playback === 'paused' && context?.state === 'running' && context.suspend && !suspended) {
      suspended = true;
      void context.suspend().catch(() => {});
    }
    snapshot = engine?.getState() ?? null;
    if (signals.media && playback !== state.playback) {
      signals.media.setPlaying(playback === 'playing' || playback === 'starting');
    }
    if (signals.media && snapshot && options.describe) {
      const { title, artist } = options.describe(snapshot);
      if (title !== described) {
        described = title;
        signals.media.describe(title, artist);
      }
    }
    state = {
      engine: snapshot,
      problem,
      starting,
      playback,
      sleepDeadline,
      contextState: context?.state ?? null,
    };
    for (const listener of listeners) listener();
  }

  let described: string | null = null;

  function startPolling(): void {
    poll ??= setInterval(refresh, pollMs);
  }

  /**
   * Fetch the current Preset's rendered noise bed when the reduced tier is in force, or clear
   * it otherwise. The load is asynchronous; until it lands the live engine plays (ADR 0031).
   */
  let bedRequest = 0;
  function updateNoiseBed(): void {
    if (!engine || !context || !options.loadNoiseBed) return;
    const snapshot = engine.getState();
    const preset = snapshot.preset ?? undefined;
    const request = ++bedRequest;
    if (snapshot.qualityTier !== 'reduced' || !preset) {
      engine.setNoiseBed(null);
      return;
    }
    void options.loadNoiseBed(context, preset).then((bank) => {
      if (request !== bedRequest || !engine) return;
      const now = engine.getState();
      if (now.qualityTier === 'reduced' && now.preset === preset) engine.setNoiseBed(bank);
    });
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

  /** Discard a dead context and engine; the next engine is set up as the last one was. */
  function recover(): void {
    const last = engine?.getState();
    engine?.dispose();
    engine = null;
    context = null;
    ready = null;
    if (!last) return;
    const restore = (each: Engine) => {
      each.setMode(last.mode, last.preset ?? undefined);
      for (const [id, value] of Object.entries(last.macros)) each.setMacro(id as MacroId, value);
      for (const [layer, level] of Object.entries(last.overrides.layerLevels)) {
        each.setLayerLevel(layer as LayerId, level);
      }
      for (const [id, value] of Object.entries(last.overrides.parameters)) {
        each.setParameter(id as ParameterId, value);
      }
      each.setVolume(last.volume);
      each.setNature(last.nature.blend);
      for (const { id, level, muted } of last.piece.layers) {
        if (level !== 1 || muted) each.setPieceLayer(id, { level, muted });
      }
      each.setQualityTier(last.qualityTier);
      each.setPreferenceBias(last.preferenceBias);
    };
    // First, so any control moved since applies on top.
    const queued = [...pending.entries()];
    pending.clear();
    pending.set('restore', restore);
    for (const [key, apply] of queued) pending.set(key, apply);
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
      updateNoiseBed();
      startPolling();
    });
    return ready;
  }

  const host: EngineHost = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start() {
      // A context the browser closed or broke: start again on a new one, restoring the
      // Mode, Preset, controls and overrides from the last snapshot.
      if (context?.state === 'closed') recover();
      deviceChanged = false;
      suspended = false;
      if (sleepDeadline !== null && now() >= sleepDeadline) sleepDeadline = null;
      // Only one AURA plays at a time: any other tab fades out.
      signals.tabs?.post({ type: 'playing', from: tab });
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
        .catch((error: unknown) => {
          // Shown calmly to the listener; the detail is for whoever reads the console.
          console.error('AURA: the sound engine failed to start.', error);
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
      deviceChanged = false;
      refresh();
    },
    setMode: (mode, presetId) => {
      call('mode', (each) =>
        presetId === undefined ? each.setMode(mode) : each.setMode(mode, presetId),
      );
      updateNoiseBed();
    },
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
    setQualityTier: (tier) => {
      call('tier', (each) => each.setQualityTier(tier));
      updateNoiseBed();
    },
    setVolume: (volume) => call('volume', (each) => each.setVolume(volume)),
    setNature: (blend) => call('nature', (each) => each.setNature(blend)),
    setPieceLayer: (layerId, setting) =>
      call(`piece:${layerId}`, (each) => each.setPieceLayer(layerId, setting)),
    setSleepTimer: (seconds, windDownSeconds) => {
      if (seconds > 0 && Number.isFinite(seconds)) sleepDeadline = now() + seconds * 1000;
      call('sleep', (each) =>
        windDownSeconds === undefined
          ? each.setSleepTimer(seconds)
          : each.setSleepTimer(seconds, windDownSeconds),
      );
    },
    extendSleepTimer: (seconds) => {
      if (seconds > 0 && Number.isFinite(seconds)) {
        sleepDeadline = (sleepDeadline ?? now()) + seconds * 1000;
      }
      call('sleep-extend', (each) => each.extendSleepTimer(seconds));
    },
    cancelSleepTimer: () => {
      sleepDeadline = null;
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
      updateNoiseBed();
      refresh();
    },
    outputLevel: () => engine?.getOutputLevel() ?? null,
    engine: () => engine,
    setDevicePolicy(policy) {
      devicePolicy = policy;
    },
    dispose() {
      for (const stop of stopListening) stop();
      signals.media?.onPlay(null);
      signals.media?.onPause(null);
      if (poll) clearInterval(poll);
      poll = null;
      engine?.dispose();
      engine = null;
      listeners.clear();
    },
  };

  // Signals: each only acts on what this tab is doing.
  const stopListening = [
    signals.onDeviceChange(() => {
      if (devicePolicy !== 'pause' || !engine?.getState().playing) return;
      deviceChanged = true;
      engine.stop(SIGNALLED_FADE_SECONDS);
      refresh();
    }),
    signals.tabs?.listen((message) => {
      if (message.type !== 'playing' || message.from === tab) return;
      if (engine?.getState().playing || starting) {
        engine?.stop(SIGNALLED_FADE_SECONDS);
        refresh();
      }
    }) ?? (() => {}),
  ];
  // The lock screen's play resumes only a Soundscape the listener chose there.
  signals.media?.onPlay(() => {
    if (options.resumable?.(engine?.getState().preset ?? null) ?? true) host.start();
  });
  signals.media?.onPause(() => host.stop(SIGNALLED_FADE_SECONDS));

  return host;
}
