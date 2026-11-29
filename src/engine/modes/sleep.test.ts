/**
 * Sleep, through the facade, on its flagship Preset: the darkest and slowest Mode. It must be
 * healthy over a long render, keep its very dark profile with no boomy sub-bass despite the low
 * register, sit inside the shared spectral and mono guardrails, land in the common loudness
 * region, and not loop. Scene evolution and the session darkening come with tickets 04-05.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertBandProfileWithin,
  assertIntegratedLoudnessWithin,
  assertMonoCompatible,
  assertNoClicks,
  assertNoRepetition,
  assertNoResonance,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertSpectralBalance,
  assertVariationWithin,
  bandProfile,
  integratedLoudness,
  MAX_HIGH_BAND_SHARE,
  spectralCentroid,
  spectralTilt,
} from '../../testing/audio-assertions.ts';
import { solo } from '../../testing/engine-helpers.ts';
import { offlineContext } from '../../testing/render-harness.ts';
import { saveRender } from '../../testing/wav.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, type Engine } from '../index.ts';
import { loudnessRange } from './loudness.ts';
import { FLAGSHIP_SOUNDSCAPES, flagshipPreset } from './catalogue.ts';

const SEED = 1;
const RENDER_SECONDS = 180;
const STEADY_FROM = FADE_IN_SECONDS + 2;
const WINDOW_SECONDS = 6;

const SLEEP_BANDS = [
  { name: 'sub', toHz: 60 },
  { name: 'low', fromHz: 60, toHz: 250 },
  { name: 'lowMid', fromHz: 250, toHz: 800 },
  { name: 'mid', fromHz: 800, toHz: 4000 },
  { name: 'high', fromHz: 4000 },
] as const;

async function renderSleep(
  seed = SEED,
  setup?: (engine: Engine) => void,
  seconds = RENDER_SECONDS,
): Promise<{ rendered: AudioBuffer; engine: Engine }> {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    soundscapes: FLAGSHIP_SOUNDSCAPES,
  });
  engine.setMode('sleep');
  setup?.(engine);
  engine.start();
  return { rendered: await context.startRendering(), engine };
}

describe('Sleep flagship Soundscape, through the facade', () => {
  let rendered: AudioBuffer;
  let noiseBed: AudioBuffer;
  let engine: Engine;

  beforeAll(async () => {
    ({ rendered, engine } = await renderSleep());
    ({ rendered: noiseBed } = await renderSleep(
      SEED,
      (sleepEngine) => solo(sleepEngine, 'organic-noise'),
      60,
    ));
    await saveRender(rendered, `sleep-seed-${SEED}-${RENDER_SECONDS}s`);
    const analysis = { from: STEADY_FROM };
    console.info('Sleep measurements', {
      profile: bandProfile(rendered, SLEEP_BANDS, analysis),
      centroidHz: spectralCentroid(rendered, analysis),
      tiltDbPerOctave: spectralTilt(rendered, analysis),
      integratedLufs: integratedLoudness(rendered, analysis),
    });
  }, 120_000);

  it('is healthy over three minutes: clean, click-free, no dropouts, well under the ceiling', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    assertPeakBelow(rendered, 0.5);
  });

  it('is the darkest Mode, with no boomy sub-bass for the low register', () => {
    const analysis = { from: STEADY_FROM };
    assertBandProfileWithin(
      rendered,
      [
        { name: 'sub', toHz: 60, share: { max: 0.3 } },
        { name: 'low', fromHz: 60, toHz: 250, share: { min: 0.3 } },
        { name: 'high', fromHz: 4000, share: { max: 0.02 } },
      ],
      analysis,
    );
    assertSpectralBalance(rendered, { high: { max: MAX_HIGH_BAND_SHARE } }, analysis);
    const centroid = spectralCentroid(rendered, analysis);
    expect(centroid).toBeGreaterThan(80);
    expect(centroid).toBeLessThan(220);
    expect(spectralTilt(rendered, analysis)).toBeLessThan(-2);
  });

  it('survives a mono fold-down', () => {
    assertMonoCompatible(rendered);
  });

  it('keeps its noise bed free of narrow resonances', () => {
    assertNoResonance(noiseBed, 10, { from: FADE_IN_SECONDS + 1 });
  });

  it('lands on its loudness target, 2 LU under the common one, ±1.5', () => {
    // modes/loudness.ts; levelled by `output.gainDb`.
    assertIntegratedLoudnessWithin(rendered, loudnessRange('sleep'), { from: STEADY_FROM });
  });

  it('reports its Soundscape and a root from the Sleep range', () => {
    const state = engine.getState();
    expect(state.mode).toBe('sleep');
    expect(state.soundscape.id).toBe(flagshipPreset('sleep').id);
    expect(state.harmony.rootHz).toBeGreaterThanOrEqual(65.41);
    expect(state.harmony.rootHz).toBeLessThanOrEqual(87.31);
  });

  it('has no texture events: its texture is a single steady bed', () => {
    const state = engine.getState();
    expect(state.events.active).toBe(0);
    expect(state.events.scheduled).toBe(0);
  });

  it('does not repeat its level and spectral envelope over three minutes', () => {
    assertNoRepetition(rendered, {
      windowSeconds: 4,
      hopSeconds: 2,
      minLagSeconds: 60,
      maxLagSeconds: 90,
    });
  });

  it('changes slowly, never in jumps', () => {
    assertVariationWithin(
      rendered,
      {
        levelChangePerMinute: { max: 12 },
        centroidChangePerMinute: { max: 1000 },
      },
      WINDOW_SECONDS,
      { from: STEADY_FROM },
    );
  });
});
