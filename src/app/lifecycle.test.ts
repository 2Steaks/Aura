/**
 * The Audio Lifecycle controller (handoff 6, local-first ticket 07), through the engine host
 * with a stand-in context and the recording engine: the playback state always says what is
 * heard; an interruption silences the engine (so the resume fades in) and a tap resumes; a
 * closed context is rebuilt on the next tap with the Mode, controls and overrides restored.
 * The audible side (silence, then a fade-in) is `src/engine/interrupt.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { NEUTRAL_PREFERENCE } from '../engine/index.ts';
import { createTestServices, type TestServices } from './testing/test-services.ts';

let made: TestServices[] = [];
afterEach(() => {
  for (const each of made) each.services.audio.dispose();
  made = [];
});

function services(options: Parameters<typeof createTestServices>[0] = {}) {
  const test = createTestServices(options);
  made.push(test);
  return test;
}

async function until(done: () => boolean, timeoutMs = 2000) {
  const started = performance.now();
  while (!done()) {
    if (performance.now() - started > timeoutMs) throw new Error('Timed out waiting.');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const playback = (test: TestServices) => test.services.audio.getState().playback;

describe('playback state', () => {
  it('idle → starting → playing → paused, following what is heard', async () => {
    const test = services();
    expect(playback(test)).toBe('idle');
    test.services.audio.start();
    expect(playback(test)).toBe('starting');
    await until(() => playback(test) === 'playing');
    test.services.audio.stop();
    // The stand-in context has no clock: the fade counts as finished at once.
    expect(playback(test)).toBe('paused');
  });

  it('a context that never runs is interrupted, never playing', async () => {
    const test = services({ blocked: true });
    test.services.audio.start();
    await until(() => playback(test) === 'interrupted');
    expect(test.services.audio.getState().problem).toBe('blocked');
  });

  it('no Web Audio, or an engine that cannot start, is unavailable', async () => {
    const none = services({ noWebAudio: true });
    none.services.audio.start();
    expect(playback(none)).toBe('unavailable');
    const failing = services({ failPrepare: true });
    failing.services.audio.start();
    await until(() => playback(failing) === 'unavailable');
  });
});

describe('interruptions', () => {
  it('the system suspending a playing context interrupts the engine; a tap fades back in', async () => {
    const test = services();
    test.services.audio.start();
    await until(() => playback(test) === 'playing');
    test.context.state = 'interrupted';
    await until(() => playback(test) === 'interrupted');
    const engine = test.engine();
    expect(engine?.callsTo('interrupt')).toHaveLength(1);
    expect(engine?.getState().playing).toBe(false);
    // The tap: the context resumes and the engine starts again, with its fade-in.
    test.context.state = 'running';
    test.services.audio.start();
    await until(() => playback(test) === 'playing');
    expect(engine?.callsTo('start')).toHaveLength(2);
  });

  it('Safari’s plain suspension counts the same as its interrupted state', async () => {
    const test = services();
    test.services.audio.start();
    await until(() => playback(test) === 'playing');
    test.context.state = 'suspended';
    await until(() => playback(test) === 'interrupted');
  });
});

describe('recovery', () => {
  it('a closed context is rebuilt on the next tap, with Mode, controls and overrides', async () => {
    const test = services();
    const { audio } = test.services;
    audio.start();
    await until(() => playback(test) === 'playing');
    audio.setMode('relax');
    audio.setMacro('movement', 0.2);
    audio.setVolume(0.4);
    audio.setLayerLevel('organic-noise', 0.3);
    const before = test.engines.length;
    // The browser closes the context (memory pressure, a crash in the audio process)…
    test.context.state = 'closed';
    // …and the next tap gets a new context and engine, set up as before.
    audio.start();
    await until(() => test.engines.length === before + 1 && playback(test) === 'playing');
    const rebuilt = test.engine()?.getState();
    expect(rebuilt?.mode).toBe('relax');
    expect(rebuilt?.macros.movement).toBe(0.2);
    expect(rebuilt?.volume).toBe(0.4);
    expect(rebuilt?.overrides.layerLevels['organic-noise']).toBe(0.3);
  });

  it('a recovered context keeps every kind of control, not just the sampled ones', async () => {
    const test = services();
    const { audio } = test.services;
    audio.start();
    await until(() => playback(test) === 'playing');
    audio.setMode('relax', 'relax.warm-chords-birdsong');
    const bias = {
      ...NEUTRAL_PREFERENCE,
      lean: { ...NEUTRAL_PREFERENCE.lean, intensity: 0.1 },
    };
    audio.setPreferenceBias(bias);
    audio.setQualityTier('reduced');
    audio.setNature({ x: 0.2, y: 0.8, level: 0.6 });
    audio.setPieceLayer('bed-warm-chords', { level: 0.3 });
    const before = test.engines.length;
    test.context.state = 'closed';
    audio.start();
    await until(() => test.engines.length === before + 1 && playback(test) === 'playing');
    const rebuilt = test.engine()?.getState();
    expect(rebuilt?.preset).toBe('relax.warm-chords-birdsong');
    expect(rebuilt?.nature.blend).toEqual({ x: 0.2, y: 0.8, level: 0.6 });
    expect(rebuilt?.qualityTier).toBe('reduced');
    expect(rebuilt?.preferenceBias.lean.intensity).toBeCloseTo(0.1, 5);
    const layer = rebuilt?.piece.layers.find((each) => each.id === 'bed-warm-chords');
    expect(layer?.level).toBeCloseTo(0.3, 5);
  });

  it('a reseed is a new engine, not a reset: every control comes back', async () => {
    const test = services();
    const { audio } = test.services;
    audio.start();
    await until(() => playback(test) === 'playing');
    audio.setMode('relax', 'relax.warm-chords-birdsong');
    audio.setVolume(0.4);
    audio.setMacro('movement', 0.2);
    audio.setQualityTier('reduced');
    audio.setNature({ x: 0.2, y: 0.8, level: 0.6 });
    audio.setPreferenceBias({
      ...NEUTRAL_PREFERENCE,
      lean: { ...NEUTRAL_PREFERENCE.lean, intensity: 0.1 },
    });
    audio.setPieceLayer('bed-warm-chords', { level: 0.3 });
    const before = test.engines.length;
    audio.reseed(4242);
    await until(() => test.engines.length === before + 1);
    const rebuilt = test.engine()?.getState();
    expect(rebuilt?.seed).toBe(4242);
    expect(rebuilt?.mode).toBe('relax');
    expect(rebuilt?.preset).toBe('relax.warm-chords-birdsong');
    expect(rebuilt?.volume).toBe(0.4);
    expect(rebuilt?.macros.movement).toBe(0.2);
    expect(rebuilt?.qualityTier).toBe('reduced');
    expect(rebuilt?.nature.blend).toEqual({ x: 0.2, y: 0.8, level: 0.6 });
    expect(rebuilt?.preferenceBias.lean.intensity).toBeCloseTo(0.1, 5);
    expect(rebuilt?.piece.layers.find((each) => each.id === 'bed-warm-chords')?.level).toBeCloseTo(
      0.3,
      5,
    );
  });

  it('dispose is safe twice', () => {
    const test = services();
    test.services.audio.dispose();
    expect(() => test.services.audio.dispose()).not.toThrow();
  });
});
