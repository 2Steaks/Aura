/**
 * Organic noise, through the facade, on both paths: the AudioWorklet (module loaded with
 * `loadEngineWorklets`) and the buffer fallback (forced with `disableWorklets`). Either way it
 * is healthy, gentle (no harsh highs, no raw white noise, no resonant whistle), mono-safe,
 * and it swells like weather within bounds.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertMonoCompatible,
  assertNoClicks,
  assertNoResonance,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  bandShare,
  levelOverTime,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { beforeTrim, dry, solo } from '../testing/engine-helpers.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  loadEngineWorklets,
  type Engine,
  type EngineOptions,
} from './index.ts';

const SEED = 1;
const STEADY = { from: FADE_IN_SECONDS + 1 };
/** Noise must be far darker than white noise (which has ~80% of its energy above 4 kHz). */
const MAX_NOISE_HIGH_BAND_SHARE = 0.03;

function noiseOnly(engine: Engine): Engine {
  return dry(solo(engine, 'organic-noise'), 'organic-noise');
}

interface RenderOptions extends Omit<EngineOptions, 'context'> {
  /** Load the worklet module into the context first. */
  readonly loadWorklets?: boolean;
  readonly setup?: (engine: Engine) => void;
}

async function render(
  seconds: number,
  { loadWorklets = true, setup = noiseOnly, ...options }: RenderOptions = {},
): Promise<{ rendered: AudioBuffer; worklets: 'active' | 'fallback' }> {
  const context = offlineContext(seconds);
  if (loadWorklets) expect((await loadEngineWorklets(context)).all).toBe(true);
  const engine = createEngine({ context, random: createRandomSource(SEED), ...options });
  setup(engine);
  engine.start();
  const { worklets } = engine.getState();
  return { rendered: await context.startRendering(), worklets };
}

/** The guardrails both paths must pass. */
function assertGentleNoise(rendered: AudioBuffer): void {
  assertNumericallyClean(rendered);
  assertNoClicks(rendered);
  assertNoSilence(rendered, { from: 0.1 });
  assertPeakBelow(rendered, beforeTrim(-18));
  assertSpectralBalance(rendered, { high: { max: MAX_NOISE_HIGH_BAND_SHARE } }, STEADY);
  assertNoResonance(rendered, undefined, STEADY);
  assertMonoCompatible(rendered, 2, STEADY);
}

describe('organic noise in an AudioWorklet, soloed for three minutes', () => {
  let rendered: AudioBuffer;
  let worklets: string;

  beforeAll(async () => {
    ({ rendered, worklets } = await render(180));
    await saveRender(rendered, `noise-worklet-seed-${SEED}-180s`);
  });

  it('runs on the worklet when its module is loaded', () => {
    expect(worklets).toBe('active');
  });

  it('is healthy and gentle: no harsh highs, no whistle, mono-safe', () => {
    assertGentleNoise(rendered);
  });

  it('is coloured, never raw white noise: its energy sits low', () => {
    expect(spectralCentroid(rendered, STEADY)).toBeLessThan(1500);
  });

  it('swells and recedes like weather, within bounds and never abruptly', () => {
    const levels = levelOverTime(rendered, 6, STEADY).map(({ rms }) => 20 * Math.log10(rms));
    const steps = levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level)));
    // Measured 4.7–5.2 dB over three minutes at the default movement, steps ≤ 1.5 dB.
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(2.5);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(10);
    expect(Math.max(...steps)).toBeLessThan(2.5);
  });
});

describe('organic noise fallback', () => {
  it('falls back to buffer noise when worklets are disabled, and still sounds clean', async () => {
    const { rendered, worklets } = await render(60, { disableWorklets: true });
    await saveRender(rendered, `noise-fallback-seed-${SEED}-60s`);
    expect(worklets).toBe('fallback');
    assertGentleNoise(rendered);
  });

  it('falls back when the module was never loaded', async () => {
    const { rendered, worklets } = await render(12, { loadWorklets: false });
    expect(worklets).toBe('fallback');
    assertRmsWithin(rendered, { min: 1e-4 }, STEADY);
  });

  it('sounds like the worklet path: same level and colour', async () => {
    const worklet = (await render(30)).rendered;
    const fallback = (await render(30, { disableWorklets: true })).rendered;
    const db = (x: number) => 20 * Math.log10(x);
    expect(
      Math.abs(
        db(assertRmsWithin(worklet, {}, STEADY)) - db(assertRmsWithin(fallback, {}, STEADY)),
      ),
    ).toBeLessThan(1.5);
    expect(spectralCentroid(fallback, STEADY) / spectralCentroid(worklet, STEADY)).toBeCloseTo(
      1,
      1,
    );
  });
});

describe('organic noise colours and controls', () => {
  it('follows the Soundscape’s colour selection', async () => {
    const only = (colour: 'pink' | 'brown' | 'air') =>
      render(FADE_IN_SECONDS + 6, {
        soundscapes: {
          'deep-focus': {
            texture: {
              noiseColours: { pink: 0, brown: 0, air: 0, [colour]: 1 },
            },
          },
        },
      }).then(({ rendered }) => spectralCentroid(rendered, STEADY));
    const wind = await only('brown');
    const rain = await only('pink');
    const air = await only('air');
    expect(wind).toBeLessThan(rain);
    expect(rain).toBeLessThan(air);
  });

  it('is silent, and healthy, with every colour disabled', async () => {
    const { rendered } = await render(6, {
      soundscapes: { 'deep-focus': { texture: { noiseColours: { pink: 0, brown: 0, air: 0 } } } },
    });
    assertNumericallyClean(rendered);
    // −120 dBFS before the master trim: float rounding in the bus filters, nothing sounding.
    assertPeakBelow(rendered, beforeTrim(-120), STEADY);
  });

  it('moves its bands with brightness', async () => {
    const at = (brightness: number) =>
      render(FADE_IN_SECONDS + 4, {
        setup: (engine) => {
          noiseOnly(engine);
          engine.setParameter('organic-noise.brightness', brightness);
        },
      }).then(({ rendered }) => bandShare(rendered, { fromHz: 1000 }, STEADY));
    expect(await at(1)).toBeGreaterThan((await at(0)) * 2);
  });

  it('renders reproducibly for the same Seed: exactly on the fallback, within −100 dBFS on the worklet', async () => {
    const maxDifference = (a: AudioBuffer, b: AudioBuffer) => {
      let max = 0;
      for (let channel = 0; channel < a.numberOfChannels; channel++) {
        const x = a.getChannelData(channel);
        const y = b.getChannelData(channel);
        for (let i = 0; i < x.length; i++) max = Math.max(max, Math.abs((x[i] ?? 0) - (y[i] ?? 0)));
      }
      return max;
    };
    const fallback = () => render(20, { disableWorklets: true }).then(({ rendered }) => rendered);
    expect(maxDifference(await fallback(), await fallback())).toBe(0);
    // With an AudioWorklet active, Chromium's offline render differs between runs at the
    // float-rounding level (measured ≤ 1.5e-6, about −116 dBFS; see ADR 0008).
    const worklet = () => render(20).then(({ rendered }) => rendered);
    expect(maxDifference(await worklet(), await worklet())).toBeLessThan(1e-5);
  });
});
