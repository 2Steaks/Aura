/**
 * Applying a preference bias (personalisation, handoff 4, ticket 01), through the engine
 * facade: a neutral bias is the designed sound sample for sample, a low-movement bias audibly
 * stills the drifts, stays healthy, and arrives as a glide with no discontinuity.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  levelOverTime,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { dry, maxSampleDifference, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  MACRO,
  NEUTRAL_PREFERENCE,
  type Engine,
} from './index.ts';

const SEED = 1;
const CEILING = 10 ** (-1 / 20);
const SETTLED = FADE_IN_SECONDS + MACRO.smoothingSeconds + 2;
const LESS_MOVEMENT = { ...NEUTRAL_PREFERENCE, movement: -1 };

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(SEED) });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

/** How far the bed's brightness wanders over 6 s windows (max / min centroid). */
function drift(rendered: AudioBuffer): number {
  const series = levelOverTime(rendered, 6, { from: SETTLED }).map(({ from, to }) =>
    spectralCentroid(rendered, { from, to }),
  );
  return Math.max(...series) / Math.min(...series);
}

const bed = (engine: Engine) =>
  dry(solo(engine, 'atmospheric-foundation'), 'atmospheric-foundation');

describe('preference bias', () => {
  it('neutral is the designed sound, sample for sample', async () => {
    const plain = await render(20);
    const neutral = await render(20, (engine) => engine.setPreferenceBias(NEUTRAL_PREFERENCE));
    expect(maxSampleDifference(plain, neutral)).toBe(0);
  });

  it('a low-movement bias stills the drifts, and stays healthy', async () => {
    const designed = await render(SETTLED + 60, bed);
    const still = await render(SETTLED + 60, (engine) => {
      bed(engine);
      engine.setPreferenceBias(LESS_MOVEMENT);
    });
    assertNumericallyClean(still);
    assertNoClicks(still);
    assertPeakBelow(still, CEILING);
    expect(drift(still)).toBeLessThan(drift(designed));
    const engine = createEngine({ context: offlineContext(1) });
    engine.setPreferenceBias({ ...NEUTRAL_PREFERENCE, movement: -7, density: Number.NaN });
    expect(engine.getState().preferenceBias).toEqual({ ...NEUTRAL_PREFERENCE, movement: -1 });
  }, 60_000);

  it('applied mid-render, it glides in without a discontinuity', async () => {
    const rendered = await render(40, (engine, context) => {
      at(context, 20, () =>
        engine.setPreferenceBias({ intensity: -1, movement: -1, brightness: -1, density: -1 }),
      );
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
  }, 60_000);
});
