/**
 * Long-render checks for the first real AURA layer (the harmonic pad), driven through the
 * facade only: it must be healthy over a long render, spectrally gentle, and audibly alive
 * (slowly varying in level and brightness) without ever clicking.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertSpectralBalance,
  bandShare,
  levelOverTime,
  MAX_HIGH_BAND_SHARE,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { solo } from '../testing/engine-helpers.ts';
import { saveRender } from '../testing/wav.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS } from './index.ts';

const LONG_RENDER_SECONDS = 45;
const SEED = 1;

/** Analysis starts once the start fade-in is over. */
const STEADY_FROM = FADE_IN_SECONDS + 0.5;

/** Window for "level/brightness over time": long enough to average out the slow beating. */
const ANALYSIS_WINDOW_SECONDS = 4;

/** -6 dBFS: the layer sits far below the ceiling, leaving the master bus limiter idle. */
const PEAK_CEILING = 0.5;

/** Below this the bass would read as pressure rather than warmth. */
const SUB_BASS_EDGE_HZ = 60;
const MAX_SUB_BASS_SHARE = 0.01;

/** A warm pad should be far darker than the general harshness limit. */
const MAX_PAD_HIGH_BAND_SHARE = 0.02;

async function renderPad(seed: number, seconds = LONG_RENDER_SECONDS): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  solo(createEngine({ context, random: createRandomSource(seed) }), 'harmonic-pad').start();
  return context.startRendering();
}

/** Level over consecutive analysis windows of the steady part of the render. */
const steadyLevels = (rendered: AudioBuffer) =>
  levelOverTime(rendered, ANALYSIS_WINDOW_SECONDS, { from: STEADY_FROM });

const db = (ratio: number) => 20 * Math.log10(ratio);

describe('harmonic pad, long render', () => {
  let rendered: AudioBuffer;

  beforeAll(async () => {
    rendered = await renderPad(SEED);
    await saveRender(rendered, `harmonic-pad-seed-${SEED}-${LONG_RENDER_SECONDS}s`);
  });

  it('stays numerically clean, below the peak ceiling, click-free and never silent', () => {
    assertNumericallyClean(rendered);
    assertPeakBelow(rendered, PEAK_CEILING);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
  });

  it('is warm: no harsh high-frequency energy and no excessive sub-bass', () => {
    const steady = { from: STEADY_FROM };
    assertSpectralBalance(rendered, { high: { max: MAX_PAD_HIGH_BAND_SHARE } }, steady);
    expect(MAX_PAD_HIGH_BAND_SHARE).toBeLessThan(MAX_HIGH_BAND_SHARE);
    expect(bandShare(rendered, { toHz: SUB_BASS_EDGE_HZ }, steady)).toBeLessThan(
      MAX_SUB_BASS_SHARE,
    );
  });

  it('drifts in level slowly and within a bounded range', () => {
    const levels = steadyLevels(rendered).map(({ rms }) => rms);
    const spread = db(Math.max(...levels) / Math.min(...levels));
    const steps = levels.slice(1).map((level, i) => Math.abs(db(level / (levels[i] ?? level))));

    // Audibly moving: at least 1 dB between the quietest and loudest stretch...
    expect(spread).toBeGreaterThan(1);
    // ...but never swelling or sagging by more than 6 dB overall,
    expect(spread).toBeLessThan(6);
    // and never more than 4 dB from one 4 s window to the next: a slow swell, never a jump
    // (the click checks guard against anything abrupt). Was 3 dB for the fixed six-tone chord;
    // the director's thinner chords (four tones at times) average less of each voice's slow
    // beating, and the shared swell adds its own ±2 dB (measured largest step: 3.4 dB).
    expect(Math.max(...steps)).toBeLessThan(4);
  });

  it('drifts in brightness slowly and within a bounded range', () => {
    const centroids = steadyLevels(rendered).map((w) => spectralCentroid(rendered, w));
    const mean = centroids.reduce((sum, c) => sum + c, 0) / centroids.length;
    const spread = (Math.max(...centroids) - Math.min(...centroids)) / mean;

    // The tone colour wanders by at least 10% of its average brightness...
    expect(spread).toBeGreaterThan(0.1);
    // ...while staying in a soft, warm register throughout.
    expect(Math.min(...centroids)).toBeGreaterThan(120);
    expect(Math.max(...centroids)).toBeLessThan(1200);
  });
});

describe('harmonic pad, across seeds', () => {
  it('is healthy and gentle for other seeds too', async () => {
    for (const seed of [2, 77, 4096]) {
      const other = await renderPad(seed, 20);
      assertNumericallyClean(other);
      assertPeakBelow(other, PEAK_CEILING);
      assertNoClicks(other);
      assertNoSilence(other, { from: 0.1 });
      assertSpectralBalance(
        other,
        { high: { max: MAX_PAD_HIGH_BAND_SHARE } },
        { from: STEADY_FROM },
      );
      expect(bandShare(other, { toHz: SUB_BASS_EDGE_HZ }, { from: STEADY_FROM })).toBeLessThan(
        MAX_SUB_BASS_SHARE,
      );
    }
  });
});
