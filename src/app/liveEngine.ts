import {
  createEngine,
  createRandomSource,
  FADE_OUT_SECONDS,
  FLAGSHIP_PRESETS,
  loadEngineWorklets,
  MODE_DEFINITIONS,
  type Engine,
  type EngineSnapshot,
  type LayerId,
  type MacroId,
  type OutputLevel,
  type PreferenceBias,
  type QualityTier,
  type ParameterId,
} from '../engine/index.ts';

/**
 * Thin adapter between the UI and the engine. It owns the one live AudioContext.
 *
 * Autoplay rules (iOS Safari especially) only let audio start inside a user gesture.
 * The context must be created and `resume()` called synchronously in the tap handler,
 * not after an `await`, so `startLive` must be called directly from the event. The engine's
 * AudioWorklet module then loads (a few milliseconds, once per context) before the engine is
 * created and started; once the context is running, starting a little later is allowed.
 *
 * The UI reads what the engine is doing from the engine's own snapshot, which every call
 * returns, never from a flag of its own. Until the facade has `subscribe` (architecture
 * §4.2), the adapter re-reads the snapshot after its own calls.
 */
let context: AudioContext | null = null;
let engine: Engine | null = null;
/** The first engine, once the worklet module has loaded (or failed to: fallbacks are used). */
let ready: Promise<Engine> | null = null;
/** Seed for the next engine created; null draws a fresh one. */
let nextSeed: number | null = null;

interface AudioSessionNavigator {
  audioSession?: { type: string };
}

function makeEngine(audio: AudioContext): Engine {
  const seed = nextSeed;
  nextSeed = null;
  // The designed Modes and their flagship Presets: Deep Focus (the default Mode) plays its
  // flagship Soundscape and evolves through its Scenes.
  const library = { presets: FLAGSHIP_PRESETS, modes: MODE_DEFINITIONS };
  return createEngine(
    seed === null
      ? { context: audio, ...library }
      : { context: audio, random: createRandomSource(seed), ...library },
  );
}

function unlock(): Promise<Engine> {
  if (!context) {
    // Safari 17+: play through the ringer/silent switch like a media app would.
    const session = (navigator as AudioSessionNavigator).audioSession;
    if (session) session.type = 'playback';
    context = new AudioContext({ latencyHint: 'playback' });
  }
  // Synchronously, inside the gesture.
  if (context.state !== 'running') void context.resume();
  const audio = context;
  ready ??= loadEngineWorklets(audio).then(() => {
    engine = makeEngine(audio);
    return engine;
  });
  return ready;
}

/** The engine's current snapshot, or null before the first start (no context exists yet). */
export function liveState(): EngineSnapshot | null {
  return engine?.getState() ?? null;
}

/** The actual output level, or null before the first start. */
export function liveOutputLevel(): OutputLevel | null {
  return engine?.getOutputLevel() ?? null;
}

/** Unlock audio if needed and start. Resolves with the snapshot after the call. */
export async function startLive(): Promise<EngineSnapshot> {
  await unlock();
  // The engine current now: a Seed change while the module loaded may have replaced it.
  const live = engine;
  if (!live) throw new Error('The engine was not created.');
  live.start();
  return live.getState();
}

/** Stop with the engine's fade-out. Returns the snapshot after the call (null if never started). */
export function stopLive(): EngineSnapshot | null {
  engine?.stop();
  return liveState();
}

/**
 * Play from `seed` instead. Before the first start, the first engine uses it. Afterwards the
 * current engine fades out while a new one with the new Seed fades in (if it was playing),
 * and the old one is disposed once silent. Must be called from a user gesture, like start.
 * `configure` sets the new engine up before it starts (a favourite's Mode, macros and bias).
 */
export function setLiveSeed(
  seed: number,
  configure?: (engine: Engine) => void,
): EngineSnapshot | null {
  nextSeed = seed >>> 0;
  if (!context || !engine) return null;
  // The worklet module is already loaded on this context: a new engine can be made at once.
  const old = engine;
  const wasPlaying = old.getState().playing;
  // The short fade, whatever the Mode's own stop fade: this is a cross-fade, not an ending.
  old.stop(FADE_OUT_SECONDS);
  setTimeout(() => old.dispose(), (FADE_OUT_SECONDS + 0.2) * 1000);
  engine = makeEngine(context);
  configure?.(engine);
  if (wasPlaying) engine.start();
  return engine.getState();
}

export function setLiveLayerLevel(layer: LayerId, level: number): EngineSnapshot | null {
  engine?.setLayerLevel(layer, level);
  return liveState();
}

export function setLiveParameter(id: ParameterId, value: number): EngineSnapshot | null {
  engine?.setParameter(id, value);
  return liveState();
}

export function setLiveMacro(id: MacroId, value: number): EngineSnapshot | null {
  engine?.setMacro(id, value);
  return liveState();
}

export function setLiveQualityTier(tier: QualityTier): EngineSnapshot | null {
  engine?.setQualityTier(tier);
  return liveState();
}

export function setLivePreferenceBias(bias: PreferenceBias): EngineSnapshot | null {
  engine?.setPreferenceBias(bias);
  return liveState();
}
