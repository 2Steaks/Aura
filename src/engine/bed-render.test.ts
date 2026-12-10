/**
 * The rendered Coloured noise bed for phones (ADR 0031): 900 s of the reduced-tier Soundscape
 * through the real engine, captured before the master bus so the live master still applies
 * volume, tilt, guard and safety at playback. Runs only under `npm run render-bed`
 * (`AURA_WRITE_RENDERS=1`); the WAV is the input to the bed encoder.
 *
 * The bed is trimmed after the engine's start fade-in, so looping it does not fade in again.
 * The room is included (the reduced tier's algorithmic one); the Layer and macro gains are at
 * their neutral values, which the live Layer re-applies at playback.
 */
import { describe, expect, inject, it } from 'vitest';
import { commands } from 'vitest/browser';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertRmsWithin,
  bandShare,
  integratedLoudness,
  spectralCentroid,
  truePeak,
} from '../testing/audio-assertions.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createRandomSource,
  FADE_IN_SECONDS,
  loadEngineWorklets,
  MODE_DEFINITIONS,
  PRESETS,
} from './index.ts';
import { createEngineWithDrive } from './engine.ts';

const BED_SECONDS = 900;
const TRIM_FROM = FADE_IN_SECONDS + 0.5;
const RENDER_SECONDS = BED_SECONDS + TRIM_FROM + 1;
const SPAN = { from: 0 };
const db = (linear: number) => +(20 * Math.log10(linear)).toFixed(1);

/** `seconds` of `rendered` from `from`, as its own buffer. */
function trim(rendered: AudioBuffer, from: number, seconds: number): AudioBuffer {
  const rate = rendered.sampleRate;
  const length = Math.round(seconds * rate);
  const start = Math.round(from * rate);
  const out = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  for (let channel = 0; channel < 2; channel += 1) {
    out.copyToChannel(rendered.getChannelData(channel).subarray(start, start + length), channel);
  }
  return out;
}

describe.runIf(inject('writeRenders'))('the Coloured noise bed', () => {
  it('renders 15 minutes of the reduced-tier Soundscape before the master', async () => {
    const context = offlineContext(RENDER_SECONDS);
    expect((await loadEngineWorklets(context)).all).toBe(true);
    // The pre-master tap (test-only); volume 0 mutes the master's own output, so the tap is
    // the only sound that reaches the render.
    const engine = createEngineWithDrive(
      {
        context,
        random: createRandomSource(1),
        presets: PRESETS,
        modes: MODE_DEFINITIONS,
        qualityTier: 'reduced',
      },
      1,
      undefined,
      context.destination,
    );
    engine.setMode('deep-focus', 'deep-focus.soft-noise');
    engine.setVolume(0);
    engine.start();
    const rendered = await context.startRendering();

    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    const bed = trim(rendered, TRIM_FROM, BED_SECONDS);
    await saveRender(bed, 'bed-deep-focus.soft-noise');

    const share = (from: number, to: number) =>
      +bandShare(bed, { fromHz: from, toHz: to }, SPAN).toFixed(4);
    const row = {
      preset: 'deep-focus.soft-noise',
      seed: 1,
      seconds: BED_SECONDS,
      qualityTier: 'reduced',
      truePeakDbfs: db(truePeak(bed, SPAN)),
      rmsDbfs: db(assertRmsWithin(bed, {}, SPAN)),
      lufs: +integratedLoudness(bed, SPAN).toFixed(1),
      centroidHz: Math.round(spectralCentroid(bed, SPAN)),
      bands: {
        sub: share(20, 60),
        low: share(60, 250),
        lowMid: share(250, 800),
        mid: share(800, 4000),
        high: share(4000, 20000),
      },
    };
    await commands.writeFile(
      'renders/bed-deep-focus.soft-noise-measurements.json',
      JSON.stringify([row], null, 2),
    );
    expect(row.seconds).toBe(900);
  }, 1_800_000);
});
