/**
 * A designed Soundscape's preview (ADR 0024): the soundscape tool (`npm run soundscape`) renders
 * the one it just compiled through the engine the app plays it with, so what the designer hears
 * is what ships. Writes `renders/soundscape-<id>.wav` and its measurements beside it: loudness
 * against its Mode's target, with the `gainDb` that would land it there, peak and band shares.
 * Runs only when the tool names a Preset.
 */
import { describe, expect, inject, it } from 'vitest';
import { commands } from 'vitest/browser';
import {
  assertNoClicks,
  assertNumericallyClean,
  bandShare,
  integratedLoudness,
  spectralCentroid,
  truePeak,
} from '../testing/audio-assertions.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { withRecorded } from '../testing/recorded.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  loudnessRange,
  MODE_DEFINITIONS,
  PRESETS,
} from '../engine/index.ts';

const PRESET = inject('preview');
const SECONDS = inject('previewSeconds');
const SPAN = { from: FADE_IN_SECONDS + 2 };
const MAX_GAIN_DB = 6;
const round = (value: number) => Number(value.toFixed(1));

describe.skipIf(!PRESET)('soundscape preview', () => {
  it(`renders ${PRESET}`, async () => {
    const preset = PRESETS.find((each) => each.id === PRESET);
    expect(preset, `no Preset ${PRESET}`).toBeDefined();
    if (!preset) return;
    const context = offlineContext(SECONDS);
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      presets: PRESETS,
      modes: MODE_DEFINITIONS,
    });
    engine.setMode(preset.mode, preset.id);
    await withRecorded(engine, context, preset);
    engine.start();
    const rendered = await context.startRendering();
    assertNumericallyClean(rendered);
    // A soundscape-skills piece's recordings (rain on canvas, drips) are full of real transients
    // the click detector, made for synthesis, takes for clicks (ADR 0027: Rainfall's own source
    // files trip it in 38 of 40 ten-second windows). Its joins are held click-free on smooth test
    // tones instead (`src/engine/manifest/player.test.ts`).
    if (!preset.piece) assertNoClicks(rendered, undefined, SPAN);
    const name = preset.id.slice(preset.mode.length + 1);
    const wav = await saveRender(rendered, `soundscape-${name}`, { enabled: true });

    const lufs = integratedLoudness(rendered, SPAN);
    const target = loudnessRange(preset.mode);
    const gainDb = preset.soundscape.output?.gainDb ?? 0;
    const centre = (target.min + target.max) / 2;
    const share = (from: number, to: number) =>
      round(100 * bandShare(rendered, { fromHz: from, toHz: to }, SPAN));
    const measurements = {
      preset: preset.id,
      wav,
      seconds: SECONDS,
      lufs: round(lufs),
      target: { min: target.min, max: target.max },
      levelled: lufs > target.min && lufs < target.max,
      gainDb,
      suggestedGainDb: round(
        Math.min(MAX_GAIN_DB, Math.max(-MAX_GAIN_DB, gainDb + (centre - lufs))),
      ),
      truePeakDbfs: round(20 * Math.log10(truePeak(rendered, SPAN))),
      centroidHz: Math.round(spectralCentroid(rendered, SPAN)),
      bandsPercent: {
        sub: share(20, 60),
        low: share(60, 250),
        lowMid: share(250, 800),
        mid: share(800, 4000),
        high: share(4000, 20000),
      },
    };
    await commands.writeFile(
      `renders/soundscape-${name}-measurements.json`,
      JSON.stringify(measurements, null, 2),
    );
  }, 1_800_000);
});
