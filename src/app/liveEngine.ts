import {
  createEngine,
  createRandomSource,
  FADE_OUT_SECONDS,
  type Engine,
  type EngineSnapshot,
  type LayerId,
  type OutputLevel,
  type ParameterId,
} from '../engine/index.ts';

/**
 * Thin adapter between the UI and the engine. It owns the one live AudioContext.
 *
 * Autoplay rules (iOS Safari especially) only let audio start inside a user gesture.
 * The context must be created and `resume()` called synchronously in the tap handler,
 * not after an `await`, so `startLive` must be called directly from the event.
 *
 * The UI reads what the engine is doing from the engine's own snapshot, which every call
 * returns, never from a flag of its own. Until the facade has `subscribe` (architecture
 * §4.2), the adapter re-reads the snapshot after its own calls.
 */
let context: AudioContext | null = null;
let engine: Engine | null = null;
/** Seed for the next engine created; null draws a fresh one. */
let nextSeed: number | null = null;

interface AudioSessionNavigator {
  audioSession?: { type: string };
}

function makeEngine(audio: AudioContext): Engine {
  const seed = nextSeed;
  nextSeed = null;
  return createEngine(
    seed === null ? { context: audio } : { context: audio, random: createRandomSource(seed) },
  );
}

function unlock(): Engine {
  if (!context || !engine) {
    // Safari 17+: play through the ringer/silent switch like a media app would.
    const session = (navigator as AudioSessionNavigator).audioSession;
    if (session) session.type = 'playback';
    context = new AudioContext({ latencyHint: 'playback' });
    engine = makeEngine(context);
  }
  if (context.state !== 'running') void context.resume();
  return engine;
}

/** The engine's current snapshot, or null before the first start (no context exists yet). */
export function liveState(): EngineSnapshot | null {
  return engine?.getState() ?? null;
}

/** The actual output level, or null before the first start. */
export function liveOutputLevel(): OutputLevel | null {
  return engine?.getOutputLevel() ?? null;
}

/** Unlock audio if needed and start. Returns the snapshot after the call. */
export function startLive(): EngineSnapshot {
  const live = unlock();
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
 */
export function setLiveSeed(seed: number): EngineSnapshot | null {
  nextSeed = seed >>> 0;
  if (!context || !engine) return null;
  const old = engine;
  const wasPlaying = old.getState().playing;
  old.stop();
  setTimeout(() => old.dispose(), (FADE_OUT_SECONDS + 0.2) * 1000);
  engine = makeEngine(context);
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
