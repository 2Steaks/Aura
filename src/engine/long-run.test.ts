/**
 * Long-run quality of the full mix (audio-engine ticket 09), through the facade: ten minutes
 * of the default Soundscape stay healthy, hold a steady loudness, keep evolving at an
 * unobtrusive rate, and never loop. The non-repetition and variation checks are the shared
 * ones from `src/testing/audio-assertions.ts` (sound-design ticket 02), each proven there
 * against synthetic looped and static signals.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoRepetition,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertVariationWithin,
  integratedLoudness,
  levelOverTime,
} from '../testing/audio-assertions.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS } from './index.ts';

const SEED = 1;
const SECONDS = 600;
const SPAN = { from: FADE_IN_SECONDS + 6 };

describe('the default Soundscape over ten minutes', () => {
  let rendered: AudioBuffer;

  beforeAll(async () => {
    const context = offlineContext(SECONDS);
    createEngine({ context, random: createRandomSource(SEED) }).start();
    rendered = await context.startRendering();
    await saveRender(rendered, `long-run-seed-${SEED}-${SECONDS}s`);
  }, 240_000);

  it('is healthy throughout: no clicks, NaN, denormals or dropouts; peaks far under the limiter', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    // Measured −7.5 to −9.6 dBFS over three Seeds' first 2 minutes (ticket 08).
    assertPeakBelow(rendered, 10 ** (-6 / 20));
  });

  it('holds its loudness: 10 s levels within a narrow band, never stepping', () => {
    // Measured (Seeds 1–2): −18.9 to −20.6 LUFS; 10 s windows spread 3.5–3.8 dB, largest
    // step 2.1–2.6 dB.
    const loudness = integratedLoudness(rendered, SPAN);
    expect(loudness).toBeGreaterThan(-23);
    expect(loudness).toBeLessThan(-17);
    const levels = levelOverTime(rendered, 10, SPAN).map(({ rms }) => 20 * Math.log10(rms));
    const steps = levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level)));
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(6);
    expect(Math.max(...steps)).toBeLessThan(3.5);
  });

  it('keeps evolving, unobtrusively: brightness and level move, never fast', () => {
    // 30 s windows. Measured: level 0.95–1.4 dB/min, centroid 41–49 Hz/min, centroid spread
    // about 107 Hz. Below the minimums the mix would be static; above the maximums its
    // evolution would draw attention.
    const variation = assertVariationWithin(
      rendered,
      {
        levelChangePerMinute: { min: 0.3, max: 3 },
        centroidChangePerMinute: { min: 15, max: 120 },
      },
      30,
      SPAN,
    );
    expect(variation.centroidSpreadHz).toBeGreaterThan(50);
  });

  it('never loops: no two windows a minute or more apart match', () => {
    // Measured strongest repeat 0.02–0.21 (Seeds 1–2) against the shared 0.97 limit.
    assertNoRepetition(rendered, { minLagSeconds: 60, maxLagSeconds: 280 });
  });
});
