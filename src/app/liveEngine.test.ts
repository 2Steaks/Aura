/**
 * The UI's engine adapter, against a real live AudioContext in Chromium: the UI learns what
 * the engine is doing from the engine's own snapshot, never from a flag of its own.
 */
import { describe, expect, it } from 'vitest';
import {
  liveState,
  setLiveLayerLevel,
  setLiveParameter,
  setLiveSeed,
  startLive,
  stopLive,
} from './liveEngine.ts';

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

describe('live engine adapter controls', () => {
  it('sets layer levels and parameters, and swaps to a new Seed keeping playback going', () => {
    startLive();
    expect(setLiveLayerLevel('harmonic-pad', 0.4)?.layerLevels['harmonic-pad']).toBe(0.4);
    expect(
      setLiveParameter('harmonic-pad.brightness', 0.2)?.parameters['harmonic-pad.brightness'],
    ).toBe(0.2);

    const swapped = setLiveSeed(4242);
    expect(swapped?.seed).toBe(4242);
    expect(swapped?.playing).toBe(true);
    stopLive();
  });
});
