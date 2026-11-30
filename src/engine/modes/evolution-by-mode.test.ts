/**
 * Change over time, Mode against Mode (sound design tickets 05–07): every Mode's internal movement
 * (the brightness and swell walks) stays within its designed rate, and Sleep's rates are the
 * lowest, Creative's the highest; at the output, every Mode's loudness changes slowly enough to
 * stay near the threshold of a noticeable change, Creative's spectrum moves the most, and none
 * repeats.
 *
 * Why the rate is judged inside, not at the output (2026-11-30): over 30 s windows the whole
 * mix's loudness moves 1.0–2.0 LU/min in every Mode, Sleep included, mostly from slow beating
 * in the sustained pad; that is about 0.5–1 LU between neighbouring windows, and the owner
 * heard Sleep as steady. The design's ceilings (`maxChangePerMinute`) are on the walks
 * themselves and have no exact output equivalent.
 */
import { beforeAll, describe, expect, inject, it } from 'vitest';
import {
  MAX_REPETITION_CORRELATION,
  repetition,
  shortTermLoudness,
  variationOverTime,
} from '../../testing/audio-assertions.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  MODE_IDS,
  type ModeId,
} from '../index.ts';

const AUDIT = inject('audit');
/** Long enough for Scene changes on every Mode's dwell (Sleep's is 240–600 s) in the audit. */
const SECONDS = AUDIT ? 900 : 360;
const SAMPLE_SECONDS = 5;
const WINDOW_SECONDS = 30;
/**
 * Output loudness change between 30 s windows, as LU per minute: a regression guard about 1.5×
 * the busiest Mode and Seed measured (Relax, 2.04), so it catches a Mode that starts to pump,
 * not a tuning change.
 */
const MAX_LOUDNESS_LU_PER_MINUTE = 3;
/** A walk may overshoot its ceiling by sampling and smoothing this much, relative. */
const RATE_TOLERANCE = 1.1;

interface Run {
  readonly brightness: number[];
  readonly swellDb: number[];
  readonly loudnessLuPerMinute: number;
  readonly centroidHzPerMinute: number;
  readonly repetition: number;
}

/** The largest change across any one-minute span of a series sampled every SAMPLE_SECONDS. */
function maxChangePerMinute(series: readonly number[]): number {
  const span = Math.round(60 / SAMPLE_SECONDS);
  let largest = 0;
  for (let i = 0; i + span < series.length; i++) {
    largest = Math.max(largest, Math.abs((series[i + span] ?? 0) - (series[i] ?? 0)));
  }
  return largest;
}

async function run(mode: ModeId, seed: number): Promise<Run> {
  const context = offlineContext(SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(mode);
  engine.start();
  const brightness: number[] = [];
  const swellDb: number[] = [];
  for (let t = FADE_IN_SECONDS + 2; t < SECONDS; t += SAMPLE_SECONDS) {
    at(context, t, () => {
      const { movement } = engine.getState();
      brightness.push(movement.brightness);
      swellDb.push(movement.swellDb);
    });
  }
  const rendered = await context.startRendering();
  const span = { from: FADE_IN_SECONDS + 2 };
  const loudness = shortTermLoudness(rendered, WINDOW_SECONDS, span).map((each) => each.lufs);
  let total = 0;
  for (let i = 1; i < loudness.length; i++) {
    total += Math.abs((loudness[i] ?? 0) - (loudness[i - 1] ?? 0));
  }
  return {
    brightness,
    swellDb,
    loudnessLuPerMinute: (total / Math.max(1, loudness.length - 1)) * (60 / WINDOW_SECONDS),
    centroidHzPerMinute: variationOverTime(rendered, WINDOW_SECONDS, span)
      .centroidChangePerMinuteHz,
    repetition: repetition(rendered, { minLagSeconds: 60, maxLagSeconds: 300 }).correlation,
  };
}

describe('change over time, Mode against Mode', () => {
  const runs = new Map<ModeId, Run[]>();
  const seeds = AUDIT ? [1, 2] : [1];

  beforeAll(
    async () => {
      for (const mode of MODE_IDS) {
        runs.set(mode, await Promise.all(seeds.map((seed) => run(mode, seed))));
      }
    },
    AUDIT ? 3_600_000 : 900_000,
  );

  it('designs Sleep the slowest and Creative the fastest, every ceiling', () => {
    const ceiling = (mode: ModeId) => MODE_DEFINITIONS[mode].maxChangePerMinute;
    for (const key of ['brightness', 'density', 'swellDb'] as const) {
      for (const mode of MODE_IDS) {
        if (mode !== 'sleep')
          expect(ceiling('sleep')[key], `${key} ${mode}`).toBeLessThan(ceiling(mode)[key]);
        if (mode !== 'creative')
          expect(ceiling('creative')[key], `${key} ${mode}`).toBeGreaterThan(ceiling(mode)[key]);
      }
    }
  });

  it('keeps every Mode’s brightness and swell within its own rate', () => {
    for (const mode of MODE_IDS) {
      const ceiling = MODE_DEFINITIONS[mode].maxChangePerMinute;
      for (const each of runs.get(mode) ?? []) {
        // Moving at all, so the ceiling checks below mean something.
        expect(maxChangePerMinute(each.brightness), `${mode} brightness moves`).toBeGreaterThan(0);
        expect(maxChangePerMinute(each.swellDb), `${mode} swell moves`).toBeGreaterThan(0);
        expect(maxChangePerMinute(each.brightness), `${mode} brightness`).toBeLessThanOrEqual(
          ceiling.brightness * RATE_TOLERANCE,
        );
        expect(maxChangePerMinute(each.swellDb), `${mode} swell`).toBeLessThanOrEqual(
          ceiling.swellDb * RATE_TOLERANCE,
        );
      }
    }
  });

  it('changes output loudness slowly in every Mode, and never repeats', () => {
    for (const mode of MODE_IDS) {
      for (const each of runs.get(mode) ?? []) {
        expect(each.loudnessLuPerMinute, `${mode} loudness`).toBeLessThan(
          MAX_LOUDNESS_LU_PER_MINUTE,
        );
        expect(each.repetition, `${mode} repetition`).toBeLessThan(MAX_REPETITION_CORRELATION);
      }
    }
  });

  it('moves Creative’s spectrum the most', () => {
    const mean = (mode: ModeId) => {
      const all = runs.get(mode) ?? [];
      return all.reduce((sum, each) => sum + each.centroidHzPerMinute, 0) / Math.max(1, all.length);
    };
    for (const mode of MODE_IDS) {
      if (mode !== 'creative') expect(mean('creative'), mode).toBeGreaterThan(mean(mode));
    }
  });
});
