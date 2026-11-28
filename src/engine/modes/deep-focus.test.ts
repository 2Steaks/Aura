/**
 * Deep Focus, through the facade, on its flagship Preset: the first end-to-end Mode test.
 * It must be healthy over a long render, keep its dark frequency profile, sit inside the
 * shared spectral and mono guardrails, land in the common loudness region, report its
 * Soundscape, and not loop. Evolution and scene changes are ticket 04's tests.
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
import { offlineContext } from '../../testing/render-harness.ts';
import { saveRender } from '../../testing/wav.ts';
import { solo } from '../../testing/engine-helpers.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, type Engine } from '../index.ts';
import { FLAGSHIP_SOUNDSCAPES, flagshipPreset } from './catalogue.ts';

const SEED = 1;
const RENDER_SECONDS = 180;
/** Analysis starts after the start fade-in, including the master bus's short delay. */
const STEADY_FROM = FADE_IN_SECONDS + 2;
const WINDOW_SECONDS = 6;

const DEEP_FOCUS_BANDS = [
  { name: 'sub', toHz: 60 },
  { name: 'low', fromHz: 60, toHz: 250 },
  { name: 'lowMid', fromHz: 250, toHz: 800 },
  { name: 'mid', fromHz: 800, toHz: 4000 },
  { name: 'high', fromHz: 4000 },
] as const;

async function renderDeepFocus(seed = SEED): Promise<{ rendered: AudioBuffer; engine: Engine }> {
  const context = offlineContext(RENDER_SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    soundscapes: FLAGSHIP_SOUNDSCAPES,
  });
  engine.setMode('deep-focus');
  engine.start();
  return { rendered: await context.startRendering(), engine };
}

async function renderDeepFocusNoiseBed(seed = SEED): Promise<AudioBuffer> {
  const context = offlineContext(60);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    soundscapes: FLAGSHIP_SOUNDSCAPES,
  });
  engine.setMode('deep-focus');
  solo(engine, 'organic-noise');
  engine.start();
  return context.startRendering();
}

describe('Deep Focus flagship Soundscape, through the facade', () => {
  let rendered: AudioBuffer;
  let noiseBed: AudioBuffer;
  let engine: Engine;

  beforeAll(async () => {
    ({ rendered, engine } = await renderDeepFocus());
    noiseBed = await renderDeepFocusNoiseBed();
    await saveRender(rendered, `deep-focus-seed-${SEED}-${RENDER_SECONDS}s`);
    const analysis = { from: STEADY_FROM };
    console.info('Deep Focus measurements', {
      profile: bandProfile(rendered, DEEP_FOCUS_BANDS, analysis),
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

  it('keeps its dark frequency profile and the shared high-frequency cap', () => {
    const analysis = { from: STEADY_FROM };
    assertBandProfileWithin(
      rendered,
      [
        // Deliberately looser than the design sheet: catch a Mode leaving its character,
        // not a taste difference.
        { name: 'sub', toHz: 60, share: { max: 0.25 } },
        { name: 'low', fromHz: 60, toHz: 250, share: { min: 0.25 } },
        { name: 'high', fromHz: 4000, share: { max: 0.06 } },
      ],
      analysis,
    );
    assertSpectralBalance(rendered, { high: { max: MAX_HIGH_BAND_SHARE } }, analysis);
    const centroid = spectralCentroid(rendered, analysis);
    expect(centroid).toBeGreaterThan(120);
    expect(centroid).toBeLessThan(450);
    expect(spectralTilt(rendered, analysis)).toBeLessThan(-1);
  });

  it('survives a mono fold-down', () => {
    assertMonoCompatible(rendered);
  });

  it('keeps its noise bed free of narrow resonances', () => {
    // The resonance check is for noise-like material; the full mix's tonal partials are
    // narrow peaks by design. The bed is where an unintended whistle would live.
    assertNoResonance(noiseBed, 10, { from: FADE_IN_SECONDS + 1 });
  });

  it('lands on the common loudness target, −20 LUFS ±1.5', () => {
    // The design's tolerance (sound-design-language.md, Loudness); levelled by `output.gainDb`.
    assertIntegratedLoudnessWithin(rendered, { min: -21.5, max: -18.5 }, { from: STEADY_FROM });
  });

  it('reports its Soundscape and a root from the Deep Focus range', () => {
    const state = engine.getState();
    expect(state.mode).toBe('deep-focus');
    expect(state.soundscape.id).toBe(flagshipPreset('deep-focus').id);
    expect(state.harmony.rootHz).toBeGreaterThanOrEqual(82.41);
    expect(state.harmony.rootHz).toBeLessThanOrEqual(110);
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
        levelChangePerMinute: { max: 20 },
        centroidChangePerMinute: { max: 2000 },
      },
      WINDOW_SECONDS,
      { from: STEADY_FROM },
    );
  });
});
