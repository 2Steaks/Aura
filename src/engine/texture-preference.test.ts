/**
 * Texture weights from personalisation (handoff 4, ticket 06), through the engine facade, over
 * long renders: a reduced weight makes a texture rarer, a ban removes it, an ineligible
 * texture keeps its designed weight unless banned, and every render stays safe.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNumericallyClean,
  assertPeakBelow,
  bandShare,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { beforeTrim, dry, maxSampleDifference, solo } from '../testing/engine-helpers.ts';
import { offlineContext } from '../testing/render-harness.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  NEUTRAL_PREFERENCE,
  type LayerId,
  type PreferenceBias,
  type SoundscapeInput,
  type TextureSource,
} from './index.ts';

const SEED = 1;
const CEILING = 10 ** (-1 / 20);
const SPAN = { from: FADE_IN_SECONDS + 1 };
/** Busy enough for the event mix to show over a few minutes. */
const BUSY: SoundscapeInput = { texture: { eventsPerMinute: { min: 12, max: 18 } } };

const weighted = (textures: Partial<Record<TextureSource, number>>): PreferenceBias => ({
  ...NEUTRAL_PREFERENCE,
  textures,
});

async function render(
  layer: LayerId,
  bias: PreferenceBias,
  seconds = 180,
  soundscape: SoundscapeInput = BUSY,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(SEED),
    soundscapes: { 'deep-focus': soundscape },
  });
  dry(solo(engine, layer), layer);
  // Before the start: the noise reads its colours when its Bloom begins.
  engine.setPreferenceBias(bias);
  engine.start();
  const rendered = await context.startRendering();
  assertNumericallyClean(rendered);
  assertNoClicks(rendered);
  assertPeakBelow(rendered, CEILING);
  return rendered;
}

describe('texture weights in the engine', () => {
  it('a reduced weight makes glints rarer; a ban removes them', async () => {
    // Glints are the brightest events: the texture's centroid follows how many there are.
    const designed = await render('environmental-texture', NEUTRAL_PREFERENCE);
    const rarer = await render('environmental-texture', weighted({ glint: 0.25 }));
    const banned = await render('environmental-texture', weighted({ glint: 0, grain: 0 }));
    expect(spectralCentroid(rarer, SPAN)).toBeLessThan(spectralCentroid(designed, SPAN));
    // With glints and grains banned only resonances remain (160–480 Hz, soft harmonics): the
    // share above 800 Hz falls to a small fraction of the designed mix's.
    const above = (buffer: AudioBuffer) => bandShare(buffer, { fromHz: 800 }, SPAN);
    expect(above(banned)).toBeLessThan(above(designed) / 5);
  }, 300_000);

  it('a banned noise colour never plays', async () => {
    // Rain and wind banned: only the quiet air band is left, far brighter than the mix…
    const designed = await render('organic-noise', NEUTRAL_PREFERENCE, 60);
    const airOnly = await render('organic-noise', weighted({ pink: 0, brown: 0 }), 60);
    expect(spectralCentroid(airOnly, SPAN)).toBeGreaterThan(spectralCentroid(designed, SPAN) * 2);
    // …and with every colour banned the noise is silent.
    const none = await render('organic-noise', weighted({ pink: 0, brown: 0, air: 0 }), 20);
    // −120 dBFS before the trim: float rounding in the bus filters, nothing sounding.
    assertPeakBelow(none, beforeTrim(-120), SPAN);
  }, 120_000);

  it('an ineligible texture keeps its designed weight, unless banned', async () => {
    const onlyNoise: SoundscapeInput = {
      ...BUSY,
      personalisation: { textures: ['pink', 'brown', 'air'] },
    };
    const designed = await render('environmental-texture', NEUTRAL_PREFERENCE, 60, onlyNoise);
    const learned = await render('environmental-texture', weighted({ glint: 0.25 }), 60, onlyNoise);
    expect(maxSampleDifference(designed, learned)).toBe(0);
    const banned = await render(
      'environmental-texture',
      weighted({ glint: 0, grain: 0 }),
      60,
      onlyNoise,
    );
    expect(maxSampleDifference(designed, banned)).toBeGreaterThan(0);
  }, 180_000);
});
