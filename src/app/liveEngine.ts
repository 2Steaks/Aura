import { createEngine, type Engine } from '../engine/index.ts';

/**
 * Thin adapter between the UI and the engine. It owns the one live AudioContext.
 *
 * Autoplay rules (iOS Safari especially) only let audio start inside a user gesture.
 * The context must be created and `resume()` called synchronously in the tap handler,
 * not after an `await`, so `toggle` must be called directly from the event.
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

export function startLive(): void {
  unlock().start();
}

export function stopLive(): void {
  engine?.stop();
}
