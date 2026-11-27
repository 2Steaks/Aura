/**
 * Space stage, through the facade: the shared reverb and delay place the mix in one room
 * without harming it (healthy, gentle, mono-compatible, alive in stereo, never rhythmic), and
 * each Layer's sends shape how much of it goes there.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertMonoCompatible,
  assertNoClicks,
  assertNoPeriodicity,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  assertStereoMovement,
  MAX_HIGH_BAND_SHARE,
} from '../testing/audio-assertions.ts';
import { maxSampleDifference, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { createEngine, createRandomSource, FADE_IN_SECONDS, type Engine } from './index.ts';

const SEED = 1;
const LONG_RENDER_SECONDS = 40;
/** The return fades in with the Layers, and the room fills for its decay time after that. */
const FULL_FROM = FADE_IN_SECONDS + 5;

/** Echo lags worth looking for: from a slap-back to well past the longest delay line. */
const ECHO_LAGS = { min: 0.25, max: 3 };

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
  seed = SEED,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(seed) });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

/** The pad alone, with its sends at the given levels. */
const sends = (reverb: number, delay: number) => (engine: Engine) => {
  solo(engine, 'harmonic-pad');
  engine.setParameter('harmonic-pad.reverb-send', reverb);
  engine.setParameter('harmonic-pad.delay-send', delay);
};

describe('space stage, long render', () => {
  let rendered: AudioBuffer;

  beforeAll(async () => {
    rendered = await render(LONG_RENDER_SECONDS);
    await saveRender(rendered, `space-default-seed-${SEED}-${LONG_RENDER_SECONDS}s`);
  });

  it('is healthy: no clicks, NaN, denormals or dropouts, well under the ceiling', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    assertPeakBelow(rendered, 0.5);
  });

  it('keeps the highs soft', () => {
    assertSpectralBalance(rendered, { high: { max: MAX_HIGH_BAND_SHARE } }, { from: FULL_FROM });
  });

  it('survives a mono fold-down', () => {
    // The dry pad is mostly correlated; the room is wide but partly shared between channels.
    assertMonoCompatible(rendered, 1.5, { from: FULL_FROM });
  });

  it('moves in stereo over time', () => {
    assertStereoMovement(rendered, 0.5, 2, { from: FULL_FROM });
  });

  it('never forms a rhythmic echo pattern', () => {
    assertNoPeriodicity(rendered, ECHO_LAGS, undefined, { from: FULL_FROM });
  });
});

describe('space stage sends', () => {
  it('add the room audibly, and clamp out-of-range values', async () => {
    const level = (rendered: AudioBuffer) => assertRmsWithin(rendered, {}, { from: FULL_FROM });
    const seconds = FULL_FROM + 3;
    const dry = level(await render(seconds, sends(0, 0)));
    const wet = level(await render(seconds, sends(1, 1)));
    const over = level(await render(seconds, sends(5, 5)));

    expect(wet).toBeGreaterThan(dry * 1.2);
    expect(over).toBeCloseTo(wet, 6);
  });

  it('never echo rhythmically, even with the delay alone at full send', async () => {
    const rendered = await render(FULL_FROM + 20, sends(0, 1));
    await saveRender(rendered, 'space-delay-only');
    assertNoClicks(rendered);
    assertNoPeriodicity(rendered, ECHO_LAGS, undefined, { from: FULL_FROM });
  });

  it.each(['harmonic-pad.reverb-send', 'harmonic-pad.delay-send'] as const)(
    'smooth instantaneous 0↔1 jumps of %s so they never click',
    async (id) => {
      const jumps = [0.03, 0.53, 1.07].map((offset) => FADE_IN_SECONDS + offset);
      const rendered = await render(FADE_IN_SECONDS + 3, (engine, context) => {
        engine.setParameter(id, 0);
        for (const [n, time] of jumps.entries()) {
          at(context, time, () => engine.setParameter(id, n % 2 === 0 ? 1 : 0));
        }
      });
      assertNumericallyClean(rendered);
      assertNoClicks(rendered);
    },
  );

  it('build the same room for the same Seed (to within −80 dBFS)', async () => {
    // Without the dry signal, the output is the room (and the Seed's chord) alone. A tolerance
    // rather than identity: see the open reproducibility item in the development status.
    const wetOnly = (seed: number) => render(FULL_FROM, sends(1, 0), seed);
    expect(maxSampleDifference(await wetOnly(3), await wetOnly(3))).toBeLessThan(1e-4);
  });
});
