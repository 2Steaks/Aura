/**
 * Reference renders for the engine's listening sign-off (audio-engine ticket 11): the default
 * Soundscape's full mix for five minutes, and each Layer soloed (in the room, as heard in the
 * mix) for three, written to `renders/reference-*.wav`. Runs only with `npm run test:renders`:
 * the same material is already judged numerically by the Layer and long-run tests, so normal
 * runs don't pay for it twice. It prints each render's figures for the development status.
 */
import { describe, inject, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  bandProfile,
  integratedLoudness,
  spectralCentroid,
  stereoImage,
} from '../testing/audio-assertions.ts';
import { solo } from '../testing/engine-helpers.ts';
import { offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_IDS,
  type LayerId,
} from './index.ts';

const SEED = 1;
const SPAN = { from: FADE_IN_SECONDS + 2 };
const BANDS = [
  { name: 'sub', toHz: 60 },
  { name: 'low', fromHz: 60, toHz: 250 },
  { name: 'lowMid', fromHz: 250, toHz: 800 },
  { name: 'mid', fromHz: 800, toHz: 4000 },
  { name: 'high', fromHz: 4000 },
];

async function reference(name: string, seconds: number, layer?: LayerId): Promise<void> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(SEED) });
  if (layer) solo(engine, layer);
  engine.start();
  const rendered = await context.startRendering();
  await saveRender(rendered, `reference-${name}-seed-${SEED}-${seconds}s`);
  assertNumericallyClean(rendered);
  assertNoClicks(rendered);
  const peakDbfs = 20 * Math.log10(assertPeakBelow(rendered, 10 ** (-6 / 20)));
  const profile = bandProfile(rendered, BANDS, SPAN);
  console.info(
    `reference ${name}`,
    JSON.stringify({
      peakDbfs: +peakDbfs.toFixed(1),
      lufs: +integratedLoudness(rendered, SPAN).toFixed(1),
      centroidHz: Math.round(spectralCentroid(rendered, SPAN)),
      widthDb: +stereoImage(rendered, SPAN).widthDb.toFixed(1),
      bands: Object.fromEntries(Object.entries(profile).map(([k, v]) => [k, +v.toFixed(4)])),
    }),
  );
}

describe.runIf(inject('writeRenders'))('reference renders', () => {
  it('full mix, five minutes', () => reference('full-mix', 300), 240_000);
  for (const layer of LAYER_IDS) {
    it(`${layer} soloed, three minutes`, () => reference(layer, 180, layer), 180_000);
  }
});
