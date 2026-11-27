import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  SILENCE_FLOOR,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  MODE_IDS,
  type Engine,
  type ModeId,
} from './index.ts';

const SAMPLE_RATE = 48_000;

function renderContext(seconds: number): OfflineAudioContext {
  return new OfflineAudioContext({
    numberOfChannels: 2,
    length: Math.round(SAMPLE_RATE * seconds),
    sampleRate: SAMPLE_RATE,
  });
}

/** Run `action` at exactly `seconds` into the offline render. */
function at(context: OfflineAudioContext, seconds: number, action: () => void): void {
  void context.suspend(seconds).then(() => {
    try {
      action();
    } finally {
      void context.resume();
    }
  });
}

/** Render `seconds` of a started engine with a fixed seed, after `setup` has run. */
async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
  seed = 1,
): Promise<AudioBuffer> {
  const context = renderContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(seed) });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

/** By now the start fade-in has finished and any smoothing has settled. */
const SETTLED = FADE_IN_SECONDS + 0.5;
const STEADY_RENDER = SETTLED + 0.5;

/** RMS of the steady state. */
const steadyRms = (rendered: AudioBuffer) =>
  assertRmsWithin(rendered, {}, { from: SETTLED, to: STEADY_RENDER });

/** Jump times just after the fade-in, unrelated to each other and to the waveform. */
const JUMPS = [0.03, 0.53, 1.07].map((offset) => FADE_IN_SECONDS + offset);

describe('layer level', () => {
  it('scales the layer audibly and clamps out-of-range values in the output', async () => {
    const full = steadyRms(
      await render(STEADY_RENDER, (engine) => engine.setLayerLevel('harmonic-pad', 1)),
    );
    const half = steadyRms(
      await render(STEADY_RENDER, (engine) => engine.setLayerLevel('harmonic-pad', 0.5)),
    );
    const over = steadyRms(
      await render(STEADY_RENDER, (engine) => engine.setLayerLevel('harmonic-pad', 7)),
    );
    const under = await render(STEADY_RENDER, (engine) => engine.setLayerLevel('harmonic-pad', -2));

    expect(full).toBeGreaterThan(0.01);
    expect(half).toBeLessThan(full * 0.5);
    expect(half).toBeGreaterThan(full * 0.05);
    expect(over).toBeCloseTo(full, 6);
    assertPeakBelow(under, SILENCE_FLOOR / 10, { from: 1 });
  });

  it('smooths instantaneous 0→1 and 1→0 jumps so they never click', async () => {
    const [up, down, upAgain] = JUMPS as [number, number, number];
    const rendered = await render(upAgain + 1.5, (engine, context) => {
      engine.setLayerLevel('harmonic-pad', 0);
      // Offline suspends land on 128-sample boundaries; several jumps at unrelated times
      // make sure at least one hits the waveform well away from a zero crossing.
      at(context, up, () => engine.setLayerLevel('harmonic-pad', 1));
      at(context, down, () => engine.setLayerLevel('harmonic-pad', 0));
      at(context, upAgain, () => engine.setLayerLevel('harmonic-pad', 1));
    });
    await saveRender(rendered, 'layer-level-jump');

    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, SILENCE_FLOOR / 10, { from: 1, to: up });
    expect(assertRmsWithin(rendered, {}, { from: upAgain + 1, to: upAgain + 1.5 })).toBeGreaterThan(
      0.01,
    );
  });
});

describe('parameters', () => {
  it('start at their defaults and clamp to their safe range', () => {
    const engine = createEngine({ context: renderContext(1) });
    expect(engine.getState().parameters['harmonic-pad.brightness']).toBe(0.5);

    engine.setParameter('harmonic-pad.brightness', 5);
    expect(engine.getState().parameters['harmonic-pad.brightness']).toBe(1);

    engine.setParameter('harmonic-pad.brightness', -1);
    expect(engine.getState().parameters['harmonic-pad.brightness']).toBe(0);

    engine.setParameter('harmonic-pad.brightness', Number.NaN);
    expect(engine.getState().parameters['harmonic-pad.brightness']).toBe(0);

    expect(engine.getState().parameters['harmonic-pad.movement']).toBe(0.6);
    engine.setParameter('harmonic-pad.movement', 3);
    expect(engine.getState().parameters['harmonic-pad.movement']).toBe(1);
    engine.setParameter('harmonic-pad.movement', -3);
    expect(engine.getState().parameters['harmonic-pad.movement']).toBe(0);
  });

  it('brightness opens the filter audibly and clamps out-of-range values in the output', async () => {
    const steadyCentroid = (rendered: AudioBuffer) =>
      spectralCentroid(rendered, { from: SETTLED, to: STEADY_RENDER });
    const brightness = (value: number) =>
      render(STEADY_RENDER, (engine) => engine.setParameter('harmonic-pad.brightness', value));

    const dark = steadyCentroid(await brightness(0));
    const bright = steadyCentroid(await brightness(1));
    const over = steadyCentroid(await brightness(5));
    const under = steadyCentroid(await brightness(-1));

    // Same seed, so the only difference is the cutoff: a clearly brighter tone colour.
    expect(bright).toBeGreaterThan(dark * 1.3);
    expect(over).toBeCloseTo(bright, 6);
    expect(under).toBeCloseTo(dark, 6);
  });

  it('movement 0 holds the sound still; more movement makes it drift', async () => {
    const levelSpread = (rendered: AudioBuffer) => {
      const levels = [0, 1, 2, 3].map((i) =>
        assertRmsWithin(rendered, {}, { from: SETTLED + 2 * i, to: SETTLED + 2 * i + 2 }),
      );
      return Math.max(...levels) / Math.min(...levels);
    };
    const movement = (value: number) =>
      render(SETTLED + 8, (engine) => engine.setParameter('harmonic-pad.movement', value));

    const still = levelSpread(await movement(0));
    const moving = levelSpread(await movement(1));
    const over = levelSpread(await movement(5));

    expect(still).toBeLessThan(1.01); // within 0.1 dB: nothing drifts
    expect(moving).toBeGreaterThan(1.05);
    expect(over).toBeCloseTo(moving, 6);
  });

  it.each(['harmonic-pad.brightness', 'harmonic-pad.movement'] as const)(
    'smooth instantaneous 0↔1 jumps of %s so they never click',
    async (id) => {
      const [up, down, upAgain] = JUMPS as [number, number, number];
      const rendered = await render(upAgain + 1, (engine, context) => {
        engine.setParameter(id, 0);
        at(context, up, () => engine.setParameter(id, 1));
        at(context, down, () => engine.setParameter(id, 0));
        at(context, upAgain, () => engine.setParameter(id, 1));
      });
      await saveRender(rendered, `parameter-jump-${id}`);

      assertNumericallyClean(rendered);
      assertNoClicks(rendered);
    },
  );
});

describe('random source', () => {
  /** A scenario with a restart, so more than one generative draw is exercised. */
  const scenario = (seed: number) =>
    render(
      4,
      (engine, context) => {
        at(context, 1.5, () => engine.stop());
        at(context, 2, () => engine.start());
      },
      seed,
    );

  const identical = (a: AudioBuffer, b: AudioBuffer) =>
    Array.from({ length: a.numberOfChannels }).every((_, ch) => {
      const x = a.getChannelData(ch);
      const y = b.getChannelData(ch);
      return x.length === y.length && x.every((sample, i) => sample === y[i]);
    });

  it('gives sample-identical renders for the same seed', async () => {
    const first = await scenario(1234);
    const second = await scenario(1234);
    await saveRender(first, 'seed-1234');

    assertNumericallyClean(first);
    expect(identical(first, second)).toBe(true);
  });

  it('gives a different render for a different seed', async () => {
    expect(identical(await scenario(1234), await scenario(5678))).toBe(false);
  });
});

describe('engine state snapshot', () => {
  it('clamps layer levels to 0–1', () => {
    const engine = createEngine({ context: renderContext(1) });

    engine.setLayerLevel('harmonic-pad', 7);
    expect(engine.getState().layerLevels['harmonic-pad']).toBe(1);

    engine.setLayerLevel('harmonic-pad', -2);
    expect(engine.getState().layerLevels['harmonic-pad']).toBe(0);

    engine.setLayerLevel('harmonic-pad', 0.4);
    expect(engine.getState().layerLevels['harmonic-pad']).toBe(0.4);
  });

  it('reports playing state', () => {
    const engine = createEngine({ context: renderContext(1) });
    expect(engine.getState().playing).toBe(false);
    engine.start();
    expect(engine.getState().playing).toBe(true);
    engine.stop();
    expect(engine.getState().playing).toBe(false);
  });

  it('accepts each of the four modes and ignores unknown ones', () => {
    const engine = createEngine({ context: renderContext(1) });
    expect(MODE_IDS).toEqual(['deep-focus', 'creative', 'relax', 'sleep']);
    expect(engine.getState().mode).toBe('deep-focus');

    for (const mode of MODE_IDS) {
      engine.setMode(mode);
      expect(engine.getState().mode).toBe(mode);
    }

    engine.setMode('party' as ModeId); // e.g. a stale stored preset
    expect(engine.getState().mode).toBe('sleep');
  });
});
