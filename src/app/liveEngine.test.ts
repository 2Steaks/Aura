/**
 * The UI's engine adapter, against a real live AudioContext in Chromium: the UI learns what
 * the engine is doing from the engine's own snapshot, never from a flag of its own.
 */
import { describe, expect, it } from 'vitest';
import {
  liveState,
  setLiveLayerLevel,
  setLiveMacro,
  setLiveParameter,
  setLivePreferenceBias,
  setLiveQualityTier,
  setLiveSeed,
  startLive,
  stopLive,
} from './liveEngine.ts';

describe('live engine adapter', () => {
  it('has no engine state before the first start (no context is created on load)', () => {
    expect(liveState()).toBeNull();
  });

  it('reports the engine snapshot after each call', async () => {
    const started = await startLive();
    expect(started.playing).toBe(true);
    expect(liveState()).toEqual(started);
    // The engine's AudioWorklet module loaded on the live context.
    expect(started.worklets).toBe('active');
    // The app plays Deep Focus's flagship Preset, evolved by its conductor.
    expect(started.mode).toBe('deep-focus');
    expect(started.preset).toBe('deep-focus.flagship');
    expect(started.scene).not.toBeNull();

    const stopped = stopLive();
    expect(stopped?.playing).toBe(false);
    expect(liveState()?.playing).toBe(false);
  });
});

describe('live engine adapter controls', () => {
  it('sets layer levels and parameters, and swaps to a new Seed keeping playback going', async () => {
    await startLive();
    expect(setLiveLayerLevel('harmonic-pad', 0.4)?.layerLevels['harmonic-pad']).toBe(0.4);
    expect(
      setLiveParameter('harmonic-pad.brightness', 0.2)?.parameters['harmonic-pad.brightness'],
    ).toBe(0.2);
    expect(setLiveMacro('intensity', 0.8)?.macros.intensity).toBe(0.8);
    expect(setLiveQualityTier('reduced')?.qualityTier).toBe('reduced');
    const bias = {
      lean: { intensity: 0, movement: -0.4, brightness: 0, density: 0 },
      narrowing: { intensity: 0, movement: 0.4, brightness: 0, density: 0 },
    };
    expect(setLivePreferenceBias(bias)?.preferenceBias).toEqual(bias);

    const swapped = setLiveSeed(4242);
    expect(swapped?.seed).toBe(4242);
    expect(swapped?.playing).toBe(true);
    stopLive();
  });
});
