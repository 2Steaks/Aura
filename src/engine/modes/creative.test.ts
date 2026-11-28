/**
 * Creative, through the facade, on its flagship Preset: the brightest and most textural Mode,
 * and the one that must stay atmospheric rather than busy. It must be healthy over a long
 * render, brighter than the other Modes but under the shared high-frequency cap, sit inside the
 * mono and resonance guardrails, land in the common loudness region and not loop.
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
import { FLAGSHIP_SOUNDSCAPES, flagshipPreset } from './catalogue.ts';

const SEED = 1;
const RENDER_SECONDS = 180;
const STEADY_FROM = FADE_IN_SECONDS + 2;
const WINDOW_SECONDS = 6;

const CREATIVE_BANDS = [
  { name: 'sub', toHz: 60 },
  { name: 'low', fromHz: 60, toHz: 250 },
  { name: 'lowMid', fromHz: 250, toHz: 800 },
  { name: 'mid', fromHz: 800, toHz: 4000 },
  { name: 'high', fromHz: 4000 },
] as const;

async function renderCreative(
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
  engine.setMode('creative');
  setup?.(engine);
  engine.start();
  return { rendered: await context.startRendering(), engine };
}

describe('Creative flagship Soundscape, through the facade', () => {
  let rendered: AudioBuffer;
  let noiseBed: AudioBuffer;
  let engine: Engine;

  beforeAll(async () => {
    ({ rendered, engine } = await renderCreative());
    ({ rendered: noiseBed } = await renderCreative(
      SEED,
      (creativeEngine) => solo(creativeEngine, 'organic-noise'),
      60,
    ));
    await saveRender(rendered, `creative-seed-${SEED}-${RENDER_SECONDS}s`);
    const analysis = { from: STEADY_FROM };
    console.info('Creative measurements', {
      profile: bandProfile(rendered, CREATIVE_BANDS, analysis),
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

  it('is the brightest Mode, still under the shared high-frequency cap', () => {
    const analysis = { from: STEADY_FROM };
    assertBandProfileWithin(
      rendered,
      [
        { name: 'sub', toHz: 60, share: { max: 0.2 } },
        { name: 'low', fromHz: 60, toHz: 250, share: { min: 0.1 } },
        { name: 'high', fromHz: 4000, share: { max: 0.08 } },
      ],
      analysis,
    );
    assertSpectralBalance(rendered, { high: { max: MAX_HIGH_BAND_SHARE } }, analysis);
    const centroid = spectralCentroid(rendered, analysis);
    expect(centroid).toBeGreaterThan(250);
    expect(centroid).toBeLessThan(900);
    expect(spectralTilt(rendered, analysis)).toBeLessThan(0);
  });

  it('survives a mono fold-down despite the wider image', () => {
    assertMonoCompatible(rendered);
  });

  it('keeps its noise bed free of narrow resonances', () => {
    assertNoResonance(noiseBed, 10, { from: FADE_IN_SECONDS + 1 });
  });

  it('lands on the common loudness target, −20 LUFS ±1.5', () => {
    // The design's tolerance (sound-design-language.md, Loudness); levelled by `output.gainDb`.
    assertIntegratedLoudnessWithin(rendered, { min: -21.5, max: -18.5 }, { from: STEADY_FROM });
  });

  it('reports its Soundscape and a root from the Creative range', () => {
    const state = engine.getState();
    expect(state.mode).toBe('creative');
    expect(state.soundscape.id).toBe(flagshipPreset('creative').id);
    expect(state.harmony.rootHz).toBeGreaterThanOrEqual(82.41);
    expect(state.harmony.rootHz).toBeLessThanOrEqual(146.83);
  });

  it('does not repeat its level and spectral envelope over three minutes', () => {
    assertNoRepetition(rendered, {
      windowSeconds: 4,
      hopSeconds: 2,
      minLagSeconds: 60,
      maxLagSeconds: 90,
    });
  });

  it('changes more than the calmer Modes but never in jumps', () => {
    assertVariationWithin(
      rendered,
      {
        levelChangePerMinute: { max: 30 },
        centroidChangePerMinute: { max: 4000 },
      },
      WINDOW_SECONDS,
      { from: STEADY_FROM },
    );
  });
});
