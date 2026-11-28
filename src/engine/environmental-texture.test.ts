/**
 * Environmental texture, through the facade: sparse, soft events that never startle. Soloed
 * and dry over a long render it is healthy, has no attack sharp enough to read as a click,
 * keeps its highs gentle and never falls into a rhythm; its kinds follow the Soundscape; and
 * at the highest rate the events' nodes are released as they end, so the snapshot's count
 * stays bounded and dispose leaves nothing behind.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoPeriodicity,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { beforeTrim, dry, maxSampleDifference, roomless, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  type Engine,
  type EngineOptions,
  type SoundscapeInput,
} from './index.ts';
import { CUE_HORIZON_SECONDS } from './director/director.ts';
import { MAX_EVENTS } from './layers/environmental-texture.ts';

const SEED = 1;
const SECONDS = 360;
/** A grain holds the most nodes: its buffer source, two band-passes, envelope and panner. */
const MAX_NODES_PER_EVENT = 5;
/**
 * Events are built when the director cues them, up to its cue horizon (5 s) ahead: at the
 * busiest rate (one every 2 s at the shortest) at most 3 wait beside the 4 sounding.
 */
const MAX_HELD_EVENTS = MAX_EVENTS + Math.ceil(CUE_HORIZON_SECONDS / 2);
/** Highs stay a small part of the texture: glints are soft sines, never sparkle. */
const MAX_TEXTURE_HIGH_BAND_SHARE = 0.08;
/** The busiest the Soundscape allows (validate.ts): one event every two seconds. */
const BUSIEST: SoundscapeInput = { texture: { eventsPerMinute: { min: 30, max: 30 } } };

function textureOnly(engine: Engine): Engine {
  return dry(solo(engine, 'environmental-texture'), 'environmental-texture');
}

async function render(
  seconds: number,
  options: Omit<EngineOptions, 'context'> = {},
  during?: (engine: Engine, context: OfflineAudioContext) => void,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = textureOnly(
    createEngine({ context, random: createRandomSource(SEED), ...options }),
  );
  engine.start();
  during?.(engine, context);
  return context.startRendering();
}

const only = (kind: 'glint' | 'grain' | 'resonance'): Omit<EngineOptions, 'context'> => ({
  soundscapes: {
    'deep-focus': {
      texture: {
        events: { glint: 0, grain: 0, resonance: 0, [kind]: 1 },
        eventsPerMinute: { min: 10, max: 20 },
      },
    },
  },
});

describe('environmental texture, six minutes soloed and dry', () => {
  let rendered: AudioBuffer;

  beforeAll(async () => {
    rendered = await render(SECONDS);
    await saveRender(rendered, `texture-seed-${SEED}-${SECONDS}s`);
  }, 120_000);

  it('is healthy and soft: no clicks, NaN or harsh highs, peaks well below the ceiling', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertPeakBelow(rendered, beforeTrim(-18));
    assertSpectralBalance(rendered, { high: { max: MAX_TEXTURE_HIGH_BAND_SHARE } });
  });

  it('is sparse but present: events are heard, between quieter stretches', () => {
    assertRmsWithin(rendered, { min: beforeTrim(-60), max: beforeTrim(-30) });
  });

  it('never falls into a rhythm', () => {
    assertNoPeriodicity(rendered, { min: 1, max: 60 }, undefined, { from: FADE_IN_SECONDS });
  });

  it('renders identically for the same Seed', { timeout: 60_000 }, async () => {
    expect(maxSampleDifference(await render(60), await render(60))).toBe(0);
  });
});

describe('environmental texture in the full mix', () => {
  it('sits under the other Layers: detail, never a lead', { timeout: 120_000 }, async () => {
    const mix = async (texture: boolean) => {
      const context = offlineContext(180);
      const engine = createEngine({ context, random: createRandomSource(SEED) });
      if (!texture) engine.setLayerLevel('environmental-texture', 0);
      engine.start();
      return context.startRendering();
    };
    const withTexture = await mix(true);
    await saveRender(withTexture, `full-mix-seed-${SEED}-180s`);
    assertNumericallyClean(withTexture);
    assertNoClicks(withTexture);
    const db = (x: number) => 20 * Math.log10(x);
    const window = { from: FADE_IN_SECONDS + 1 };
    // Measured +0.0 dB on the mix's RMS: the events are heard as detail, not as more level.
    expect(
      Math.abs(
        db(assertRmsWithin(withTexture, {}, window)) -
          db(assertRmsWithin(await mix(false), {}, window)),
      ),
    ).toBeLessThan(0.5);
  });
});

describe('environmental texture kinds', () => {
  it(
    'follows the Soundscape’s selection: glints high, grains in between, resonances low',
    { timeout: 120_000 },
    async () => {
      const centroid = async (kind: 'glint' | 'grain' | 'resonance') => {
        const rendered = await render(120, only(kind));
        assertNumericallyClean(rendered);
        assertNoClicks(rendered);
        return spectralCentroid(rendered);
      };
      const resonance = await centroid('resonance');
      const grain = await centroid('grain');
      const glint = await centroid('glint');
      expect(resonance).toBeLessThan(grain);
      expect(grain).toBeLessThan(glint);
    },
  );

  it('is silent with every kind disabled', async () => {
    const rendered = await render(60, {
      // Roomless: no reverb tail from the other Layers' first moments, before `solo` mutes them.
      soundscapes: {
        'deep-focus': roomless({ texture: { events: { glint: 0, grain: 0, resonance: 0 } } }),
      },
    });
    assertNumericallyClean(rendered);
    // From 1 s: `solo` glides the other Layers out over their level smoothing.
    assertPeakBelow(rendered, 1e-9, { from: 1 });
  });
});

describe('environmental texture at the busiest rate, over a long render', () => {
  it(
    'keeps its live events and nodes bounded, and dispose leaves none behind',
    // Ten minutes of audio: about 40 s alone, past 120 s when the full suite renders at once.
    { timeout: 300_000 },
    async () => {
      const seconds = 600;
      const disposeAt = 590;
      const samples: { active: number; scheduled: number; nodes: number }[] = [];
      let afterDispose = { active: -1, scheduled: -1, nodes: -1 };
      const rendered = await render(
        seconds,
        { soundscapes: { 'deep-focus': BUSIEST } },
        (engine, context) => {
          for (let time = 1; time < disposeAt; time += 1) {
            at(context, time, () => samples.push(engine.getState().events));
          }
          at(context, disposeAt, () => engine.dispose());
          // Dispose fades over tens of milliseconds; every event has ended well before this.
          at(context, seconds - 1, () => (afterDispose = engine.getState().events));
        },
      );
      assertNumericallyClean(rendered);
      assertNoClicks(rendered);
      assertPeakBelow(rendered, 10 ** (-12 / 20));

      const peakActive = Math.max(...samples.map(({ active }) => active));
      const peakNodes = Math.max(...samples.map(({ nodes }) => nodes));
      // Busy enough to fill the pool, and never beyond it.
      expect(peakActive).toBeGreaterThanOrEqual(3);
      expect(peakActive).toBeLessThanOrEqual(MAX_EVENTS);
      expect(peakNodes).toBeLessThanOrEqual(MAX_HELD_EVENTS * MAX_NODES_PER_EVENT);
      // No growth over the session: the last minute holds no more than the first.
      const peakOver = (part: typeof samples) => Math.max(...part.map(({ nodes }) => nodes));
      expect(peakOver(samples.slice(-60))).toBeLessThanOrEqual(
        peakOver(samples.slice(0, 60)) + 2 * MAX_NODES_PER_EVENT,
      );
      expect(afterDispose).toEqual({ active: 0, scheduled: 0, nodes: 0 });
      assertPeakBelow(rendered, 1e-9, { from: disposeAt + 0.1 });
    },
  );
});
