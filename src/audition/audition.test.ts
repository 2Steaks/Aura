/**
 * Audition renders for the refinement pass (handoff 8, ticket 01): every Preset (each Mode's
 * flagship, named by its Mode, and the further Soundscapes, named by their id) at
 * three fixed Seeds for two minutes, and each at fifteen minutes on the first Seed, written to
 * `renders/audition-*.wav` with their measurements (`renders/audition-*-measurements.json`).
 * Runs only under `npm run audition`; the numbers are the baseline in the development status, and the WAVs are for A/B
 * listening against later changes.
 */
import { describe, expect, inject, it } from 'vitest';
import { commands } from 'vitest/browser';
import {
  assertNumericallyClean,
  bandShare,
  integratedLoudness,
  spectralCentroid,
  truePeak,
  assertRmsWithin,
} from '../testing/audio-assertions.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { withRecorded } from '../testing/recorded.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  MODE_DEFINITIONS,
  PRESETS,
  type ModePreset,
} from '../engine/index.ts';

export const AUDITION_SEEDS = [1, 2, 3] as const;
const SHORT_SECONDS = 120;
const LONG_SECONDS = 900;
const SPAN = { from: FADE_IN_SECONDS + 2 };
const db = (linear: number) => (20 * Math.log10(linear)).toFixed(1);

/** Flagships keep their Mode's name, so the baseline files keep theirs. */
const nameOf = (preset: ModePreset) => (preset.id.endsWith('.flagship') ? preset.mode : preset.id);

async function audition(preset: ModePreset, seed: number, seconds: number) {
  const name = nameOf(preset);
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(seed),
    presets: PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(preset.mode, preset.id);
  await withRecorded(engine, context, preset);
  engine.start();
  const rendered = await context.startRendering();
  assertNumericallyClean(rendered);
  await saveRender(rendered, `audition-${name}-seed-${seed}-${seconds}s`);
  const share = (from: number, to: number) =>
    `${(100 * bandShare(rendered, { fromHz: from, toHz: to }, SPAN)).toFixed(1)}%`;
  return {
    preset: preset.id,
    seed,
    seconds,
    truePeakDbfs: db(truePeak(rendered, { from: SPAN.from, to: Math.min(seconds, 60) })),
    rmsDbfs: db(assertRmsWithin(rendered, {}, SPAN)),
    lufs: integratedLoudness(rendered, SPAN).toFixed(1),
    centroidHz: Math.round(spectralCentroid(rendered, SPAN)),
    bands: {
      sub: share(20, 60),
      low: share(60, 250),
      lowMid: share(250, 800),
      mid: share(800, 4000),
      high: share(4000, 20000),
    },
  };
}

describe.skipIf(!inject('audition'))('audition renders', () => {
  for (const preset of PRESETS) {
    const name = nameOf(preset);
    it(`${name}: three Seeds at 2 min, one at 15 min`, async () => {
      const rows = [];
      for (const seed of AUDITION_SEEDS) rows.push(await audition(preset, seed, SHORT_SECONDS));
      rows.push(await audition(preset, AUDITION_SEEDS[0], LONG_SECONDS));
      // The measurements beside the WAVs, for the baseline record.
      await commands.writeFile(
        `renders/audition-${name}-measurements.json`,
        JSON.stringify(rows, null, 2),
      );
      expect(rows).toHaveLength(4);
    }, 1_800_000);
  }
});
