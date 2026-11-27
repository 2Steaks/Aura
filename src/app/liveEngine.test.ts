/**
 * The UI's engine adapter, against a real live AudioContext in Chromium: the UI learns what
 * the engine is doing from the engine's own snapshot, never from a flag of its own.
 */
import { describe, expect, it } from 'vitest';
import { liveState, startLive, stopLive } from './liveEngine.ts';

describe('live engine adapter', () => {
  it('has no engine state before the first start (no context is created on load)', () => {
    expect(liveState()).toBeNull();
  });

  it('reports the engine snapshot after each call', () => {
    const started = startLive();
    expect(started.playing).toBe(true);
    expect(liveState()).toEqual(started);

    const stopped = stopLive();
    expect(stopped?.playing).toBe(false);
    expect(liveState()?.playing).toBe(false);
  });
});
