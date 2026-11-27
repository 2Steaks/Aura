import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  SILENCE_FLOOR,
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
      await render(STEADY_RENDER, (engine) => engine.setLayerLevel('tone', 1)),
    );
    const half = steadyRms(
      await render(STEADY_RENDER, (engine) => engine.setLayerLevel('tone', 0.5)),
    );
    const over = steadyRms(
      await render(STEADY_RENDER, (engine) => engine.setLayerLevel('tone', 7)),
    );
    const under = await render(STEADY_RENDER, (engine) => engine.setLayerLevel('tone', -2));

    expect(full).toBeGreaterThan(0.01);
    expect(half).toBeLessThan(full * 0.5);
    expect(half).toBeGreaterThan(full * 0.05);
    expect(over).toBeCloseTo(full, 6);
    assertPeakBelow(under, SILENCE_FLOOR / 10, { from: 1 });
  });

  it('smooths instantaneous 0→1 and 1→0 jumps so they never click', async () => {
    const [up, down, upAgain] = JUMPS as [number, number, number];
    const rendered = await render(upAgain + 1.5, (engine, context) => {
      engine.setLayerLevel('tone', 0);
      // Offline suspends land on 128-sample boundaries; several jumps at unrelated times
      // make sure at least one hits the waveform well away from a zero crossing.
      at(context, up, () => engine.setLayerLevel('tone', 1));
      at(context, down, () => engine.setLayerLevel('tone', 0));
      at(context, upAgain, () => engine.setLayerLevel('tone', 1));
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
    expect(engine.getState().parameters['tone.brightness']).toBe(0.3);

    engine.setParameter('tone.brightness', 5);
    expect(engine.getState().parameters['tone.brightness']).toBe(1);

    engine.setParameter('tone.brightness', -1);
    expect(engine.getState().parameters['tone.brightness']).toBe(0);

    engine.setParameter('tone.brightness', Number.NaN);
    expect(engine.getState().parameters['tone.brightness']).toBe(0);
  });

  it('change the sound audibly and clamp out-of-range values in the output', async () => {
    const dark = steadyRms(
      await render(STEADY_RENDER, (engine) => engine.setParameter('tone.brightness', 0)),
    );
    const bright = steadyRms(
      await render(STEADY_RENDER, (e) => e.setParameter('tone.brightness', 1)),
    );
    const over = steadyRms(
      await render(STEADY_RENDER, (e) => e.setParameter('tone.brightness', 5)),
    );
    const under = steadyRms(
      await render(STEADY_RENDER, (e) => e.setParameter('tone.brightness', -1)),
    );

    expect(bright).toBeGreaterThan(dark * 1.05);
    expect(over).toBeCloseTo(bright, 6);
    expect(under).toBeCloseTo(dark, 6);
  });

  it('smooth an instantaneous 0→1 jump so it never clicks', async () => {
    const [up, down, upAgain] = JUMPS as [number, number, number];
    const rendered = await render(upAgain + 1, (engine, context) => {
      engine.setParameter('tone.brightness', 0);
      at(context, up, () => engine.setParameter('tone.brightness', 1));
      at(context, down, () => engine.setParameter('tone.brightness', 0));
      at(context, upAgain, () => engine.setParameter('tone.brightness', 1));
    });
    await saveRender(rendered, 'parameter-jump');

    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
  });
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

    engine.setLayerLevel('tone', 7);
    expect(engine.getState().layerLevels.tone).toBe(1);

    engine.setLayerLevel('tone', -2);
    expect(engine.getState().layerLevels.tone).toBe(0);

    engine.setLayerLevel('tone', 0.4);
    expect(engine.getState().layerLevels.tone).toBe(0.4);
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
