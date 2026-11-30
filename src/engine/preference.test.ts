/**
 * Preference bias (personalisation, handoff 4, tickets 01–02), through the engine facade:
 * neutral is the designed sound sample for sample; each dimension's lean moves its audio
 * correlate the intended way; in every Mode the extremes stay healthy and inside the
 * guardrails; narrowing never closes a variation range below the exploration floor; and a
 * bias arrives as a glide.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  bandShare,
  levelOverTime,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { dry, maxSampleDifference, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  EXPLORATION_FLOOR,
  FADE_IN_SECONDS,
  FLAGSHIP_PRESETS,
  MACRO,
  MODE_IDS,
  NEUTRAL_PREFERENCE,
  PREFERENCE_DIMENSIONS,
  type Engine,
  type EngineOptions,
  type ModeId,
  type PreferenceBias,
  type PreferenceDimension,
} from './index.ts';
import { narrowVariation } from './macros/macros.ts';
import { validateSoundscape } from './soundscape/validate.ts';

const SEED = 1;
const CEILING = 10 ** (-1 / 20);
const SETTLED = FADE_IN_SECONDS + MACRO.smoothingSeconds + 2;
const SPAN = { from: SETTLED };

const every = (value: number) => ({
  intensity: value,
  movement: value,
  brightness: value,
  density: value,
});
/** Lean only (no narrowing), so a correlate measures the lean alone. */
const leanOnly = (lean: Partial<Record<PreferenceDimension, number>>): PreferenceBias => ({
  lean: { ...NEUTRAL_PREFERENCE.lean, ...lean },
  narrowing: NEUTRAL_PREFERENCE.narrowing,
});
const extreme = (direction: -1 | 1): PreferenceBias => ({
  lean: every(direction),
  narrowing: every(1),
});

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = () => {},
  options: Omit<EngineOptions, 'context'> = {},
): Promise<{ rendered: AudioBuffer; tones: number }> {
  const context = offlineContext(seconds);
  const engine = createEngine({ random: createRandomSource(SEED), ...options, context });
  setup(engine, context);
  engine.start();
  const counts: number[] = [];
  for (let time = SETTLED; time < seconds; time += 2) {
    at(context, time, () => counts.push(engine.getState().harmony.chord.tonesHz.length));
  }
  const rendered = await context.startRendering();
  return { rendered, tones: counts.reduce((sum, n) => sum + n, 0) / Math.max(1, counts.length) };
}

const db = (linear: number) => 20 * Math.log10(linear);
/** How far brightness wanders over 6 s windows (max / min centroid). */
function drift(rendered: AudioBuffer): number {
  const series = levelOverTime(rendered, 6, SPAN).map(({ from, to }) =>
    spectralCentroid(rendered, { from, to }),
  );
  return Math.max(...series) / Math.min(...series);
}
const bed = (engine: Engine) =>
  dry(solo(engine, 'atmospheric-foundation'), 'atmospheric-foundation');

describe('preference bias, neutral Soundscape', () => {
  it('neutral is the designed sound, sample for sample', async () => {
    const plain = await render(20);
    const neutral = await render(20, (engine) => engine.setPreferenceBias(NEUTRAL_PREFERENCE));
    expect(maxSampleDifference(plain.rendered, neutral.rendered)).toBe(0);
  });

  it('clamps every value, and ignores non-finite ones', () => {
    const engine = createEngine({ context: offlineContext(1) });
    engine.setPreferenceBias({
      lean: { ...every(0), movement: -7, density: Number.NaN },
      narrowing: { ...every(0), brightness: 3 },
    });
    expect(engine.getState().preferenceBias).toEqual({
      lean: { ...every(0), movement: -1 },
      narrowing: { ...every(0), brightness: 1 },
    });
  });

  it('each dimension alone moves its own correlate the intended way', async () => {
    const pair = async (dimension: PreferenceDimension, setup?: (engine: Engine) => void) => {
      const run = (lean: number) =>
        render(SETTLED + 40, (engine) => {
          setup?.(engine);
          engine.setPreferenceBias(leanOnly({ [dimension]: lean }));
        });
      return [await run(-1), await run(1)] as const;
    };
    const [quiet, loud] = await pair('intensity');
    expect(db(assertRmsWithin(loud.rendered, {}, SPAN))).toBeGreaterThan(
      db(assertRmsWithin(quiet.rendered, {}, SPAN)) + 1,
    );
    const [dark, bright] = await pair('brightness');
    expect(spectralCentroid(bright.rendered, SPAN)).toBeGreaterThan(
      spectralCentroid(dark.rendered, SPAN),
    );
    const [still, lively] = await pair('movement', bed);
    expect(drift(lively.rendered)).toBeGreaterThan(drift(still.rendered));
    const [sparse, dense] = await pair('density');
    expect(dense.tones).toBeGreaterThanOrEqual(sparse.tones);
  }, 300_000);

  it('narrowing never closes a variation range below the exploration floor', () => {
    const designed = validateSoundscape();
    const narrowed = narrowVariation(designed, { lean: every(0), narrowing: every(1) });
    const width = (range: { min: number; max: number }) => range.max - range.min;
    for (const field of ['brightness', 'density', 'swellDb'] as const) {
      const ratio = width(narrowed.variation[field]) / width(designed.variation[field]);
      expect(ratio).toBeGreaterThanOrEqual(EXPLORATION_FLOOR - 1e-9);
      expect(ratio).toBeLessThan(1);
    }
    expect(narrowVariation(designed, NEUTRAL_PREFERENCE)).toBe(designed);
  });

  it('applied mid-render, a full bias glides in without a discontinuity', async () => {
    const { rendered } = await render(40, (engine, context) => {
      at(context, 20, () => engine.setPreferenceBias(extreme(-1)));
    });
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, CEILING);
  }, 180_000);
});

describe('re-applying a bias during a session', () => {
  it('steps of learning arrive as glides: no click, no level step beyond the music’s own', async () => {
    // Learning moves the bias a little at a time; the app re-applies it at most occasionally.
    const steps = [0.2, 0.4, 0.55, 0.7, 0.8];
    const run = (learning: boolean) =>
      render(SETTLED + 80, (engine, context) => {
        if (!learning) return;
        steps.forEach((lean, i) => {
          at(context, SETTLED + 11 + i * 12, () =>
            engine.setPreferenceBias({ lean: every(-lean), narrowing: every(lean) }),
          );
        });
      });
    const [learning, steady] = [await run(true), await run(false)];
    assertNumericallyClean(learning.rendered);
    assertNoClicks(learning.rendered);
    assertPeakBelow(learning.rendered, CEILING);
    const largestStep = (rendered: AudioBuffer) => {
      const levels = levelOverTime(rendered, 1, SPAN).map(({ rms }) => db(rms));
      return Math.max(...levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level))));
    };
    expect(largestStep(learning.rendered)).toBeLessThan(largestStep(steady.rendered) + 1);
  }, 180_000);
});

describe('preference bias in every Mode', () => {
  for (const mode of MODE_IDS) {
    it(`${mode}: the extremes stay healthy, and lean the intended ways`, async () => {
      // The flagship Preset without its Mode definition: no conductor, so the comparison
      // measures the bias alone.
      const run = async (direction: -1 | 1) => {
        const result = await render(
          120,
          (engine) => {
            engine.setMode(mode as ModeId);
            engine.setPreferenceBias(extreme(direction));
          },
          { presets: FLAGSHIP_PRESETS },
        );
        await saveRender(result.rendered, `preference-${mode}-${direction < 0 ? 'less' : 'more'}`);
        return result;
      };
      const [less, more] = [await run(-1), await run(1)];
      for (const { rendered } of [less, more]) {
        assertNumericallyClean(rendered);
        assertNoClicks(rendered);
        assertPeakBelow(rendered, CEILING);
        // The guardrails hold at every extreme: no harsh highs, no boomy sub.
        expect(bandShare(rendered, { fromHz: 4000 }, SPAN)).toBeLessThan(0.07);
        expect(bandShare(rendered, { toHz: 60 }, SPAN)).toBeLessThan(0.15);
      }
      expect(db(assertRmsWithin(more.rendered, {}, SPAN))).toBeGreaterThan(
        db(assertRmsWithin(less.rendered, {}, SPAN)),
      );
      expect(spectralCentroid(more.rendered, SPAN)).toBeGreaterThan(
        spectralCentroid(less.rendered, SPAN),
      );
      expect(more.tones).toBeGreaterThanOrEqual(less.tones);
    }, 300_000);
  }

  it('applies every dimension in every Mode', () => {
    expect(PREFERENCE_DIMENSIONS).toEqual(['intensity', 'movement', 'brightness', 'density']);
    expect(MODE_IDS).toEqual(['deep-focus', 'relax', 'sleep', 'adhd']);
  });
});
