import { createEngine, type Engine, type EngineSnapshot } from '../engine/index.ts';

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

interface AudioSessionNavigator {
  audioSession?: { type: string };
}

function unlock(): Engine {
  if (!context || !engine) {
    // Safari 17+: play through the ringer/silent switch like a media app would.
    const session = (navigator as AudioSessionNavigator).audioSession;
    if (session) session.type = 'playback';
    context = new AudioContext({ latencyHint: 'playback' });
    engine = createEngine({ context });
  }
  if (context.state !== 'running') void context.resume();
  return engine;
}

/** The engine's current snapshot, or null before the first start (no context exists yet). */
export function liveState(): EngineSnapshot | null {
  return engine?.getState() ?? null;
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
