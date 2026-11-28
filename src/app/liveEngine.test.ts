/**
 * The production engine host, against a real live AudioContext in Chromium: the UI learns what
 * the engine is doing from the engine's own snapshot, never from a flag of its own.
 */
import { afterEach, describe, expect, it } from 'vitest';
import type { EngineHost, HostState } from './engine-host.ts';
import { createLiveEngineHost } from './liveEngine.ts';

let host: EngineHost | null = null;

afterEach(() => {
  host?.dispose();
  host = null;
});

/** Resolves once the host's state satisfies `done`. */
function until(live: EngineHost, done: (state: HostState) => boolean): Promise<HostState> {
  return new Promise((resolve) => {
    if (done(live.getState())) return resolve(live.getState());
    const unsubscribe = live.subscribe(() => {
      if (!done(live.getState())) return;
      unsubscribe();
      resolve(live.getState());
    });
  });
}

describe('live engine host', () => {
  it('has no engine state before the first start (no context is created on load)', () => {
    host = createLiveEngineHost();
    expect(host.getState().engine).toBeNull();
    expect(host.outputLevel()).toBeNull();
  });

  it('reports the engine snapshot after each call', async () => {
    host = createLiveEngineHost();
    host.start();
    const started = (await until(host, (state) => state.engine?.playing === true)).engine;
    // The engine's AudioWorklet module loaded on the live context.
    expect(started?.worklets).toBe('active');
    // The app plays Deep Focus's flagship Preset, evolved by its conductor.
    expect(started?.mode).toBe('deep-focus');
    expect(started?.preset).toBe('deep-focus.flagship');
    expect(started?.scene).not.toBeNull();
    expect(host.getState().problem).toBeNull();

    host.stop();
    expect(host.getState().engine?.playing).toBe(false);
  });

  it('applies controls set before the first start to the engine it creates', async () => {
    host = createLiveEngineHost();
    host.setMode('relax');
    host.setMacro('intensity', 0.8);
    host.start();
    const started = (await until(host, (state) => state.engine?.playing === true)).engine;
    expect(started?.mode).toBe('relax');
    expect(started?.macros.intensity).toBe(0.8);
    host.stop();
  });
});

describe('live engine host controls', () => {
  it('sets layer levels and parameters, and swaps to a new Seed keeping playback going', async () => {
    const live = createLiveEngineHost();
    host = live;
    live.start();
    await until(live, (state) => state.engine?.playing === true);
    const engine = () => live.getState().engine;
    live.setLayerLevel('harmonic-pad', 0.4);
    expect(engine()?.layerLevels['harmonic-pad']).toBe(0.4);
    live.setParameter('harmonic-pad.brightness', 0.2);
    expect(engine()?.parameters['harmonic-pad.brightness']).toBe(0.2);
    live.setMacro('intensity', 0.8);
    expect(engine()?.macros.intensity).toBe(0.8);
    live.setQualityTier('reduced');
    expect(engine()?.qualityTier).toBe('reduced');
    const bias = {
      lean: { intensity: 0, movement: -0.4, brightness: 0, density: 0 },
      narrowing: { intensity: 0, movement: 0.4, brightness: 0, density: 0 },
    };
    live.setPreferenceBias(bias);
    expect(engine()?.preferenceBias).toEqual(bias);

    live.reseed(4242);
    expect(engine()?.seed).toBe(4242);
    expect(engine()?.playing).toBe(true);
    live.stop();
  });
});
