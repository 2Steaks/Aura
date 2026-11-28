/**
 * Deep drone and sub-bass, through the facade: grounded but controlled. Soloed over a long
 * render it is healthy; its sub stays within limits and in mono; nothing reaches below the
 * Soundscape's low cut; the bass is still carried in the band phone speakers reproduce, even
 * with the sub removed; and muting it is smooth.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  bandShare,
  levelOverTime,
} from '../testing/audio-assertions.ts';
import { beforeTrim, dry, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext, onQuantum } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_LEVEL,
  type Engine,
  type EngineOptions,
} from './index.ts';

const SEED = 1;
const LONG_RENDER_SECONDS = 120;
const STEADY_FROM = FADE_IN_SECONDS + 1;
const STEADY = { from: STEADY_FROM };
/** Upper bound on the master bus's delay (compressor look-ahead plus oversampling filters). */
const MASTER_BUS_DELAY_SECONDS = 0.03;

/** The band phone speakers and small headphones actually reproduce, where the body must be. */
const SMALL_SPEAKER_BAND = { fromHz: 200, toHz: 1000 };
const SUB_BAND = { toHz: 60 };

function droneOnly(engine: Engine): Engine {
  return dry(solo(engine, 'deep-drone'), 'deep-drone');
}

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = droneOnly,
  options: Omit<EngineOptions, 'context'> = {},
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(SEED), ...options });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

/** Mid ((L+R)/2) and side ((L−R)/2) of a stereo buffer, as mono buffers. */
function midAndSide(rendered: AudioBuffer): { mid: AudioBuffer; side: AudioBuffer } {
  const [left, right] = [rendered.getChannelData(0), rendered.getChannelData(1)];
  const make = (sign: 1 | -1) => {
    const buffer = new AudioBuffer({
      numberOfChannels: 1,
      length: rendered.length,
      sampleRate: rendered.sampleRate,
    });
    buffer.copyToChannel(
      Float32Array.from(left, (l, i) => (l + sign * (right[i] ?? 0)) / 2),
      0,
    );
    return buffer;
  };
  return { mid: make(1), side: make(-1) };
}

/** Energy (mean square) of a buffer in a band, over a window. */
const bandEnergy = (buffer: AudioBuffer, band: { fromHz?: number; toHz?: number }) =>
  bandShare(buffer, band, STEADY) * assertRmsWithin(buffer, {}, STEADY) ** 2;

describe('deep drone, soloed for two minutes', () => {
  let rendered: AudioBuffer;

  beforeAll(async () => {
    rendered = await render(LONG_RENDER_SECONDS);
    await saveRender(rendered, `drone-seed-${SEED}-${LONG_RENDER_SECONDS}s`);
  });

  it('is healthy: no clicks, NaN, denormals or dropouts, well under the ceiling', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    assertPeakBelow(rendered, beforeTrim(-18));
  });

  it('keeps its sub within limits and puts nothing below the low cut', () => {
    // Present, but not the whole of the drone (measured ~14%).
    expect(bandShare(rendered, SUB_BAND, STEADY)).toBeGreaterThan(0.05);
    expect(bandShare(rendered, SUB_BAND, STEADY)).toBeLessThan(0.3);
    // Below the neutral Soundscape's 30 Hz low cut: negligible.
    expect(bandShare(rendered, { toHz: 25 }, STEADY)).toBeLessThan(0.001);
  });

  it('keeps the sub in mono', () => {
    const { mid, side } = midAndSide(rendered);
    // Side energy below 70 Hz at least 40 dB under mid energy there.
    expect(bandEnergy(side, { toHz: 70 })).toBeLessThan(bandEnergy(mid, { toHz: 70 }) * 1e-4);
  });

  it('carries the bass where small speakers can play it', () => {
    expect(bandShare(rendered, SMALL_SPEAKER_BAND, STEADY)).toBeGreaterThan(0.05);
  });

  it('breathes only a little: the still point the rest moves around', () => {
    const levels = levelOverTime(rendered, 6, STEADY).map(({ rms }) => 20 * Math.log10(rms));
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(5);
  });
});

describe('deep drone controls', () => {
  it('still implies the bass with the sub off (missing fundamental)', async () => {
    const seconds = STEADY_FROM + 4;
    const withSub = await render(seconds);
    const withoutSub = await render(seconds, (engine) => {
      droneOnly(engine);
      engine.setParameter('deep-drone.sub', 0);
    });
    // The sub band all but empties…
    expect(bandShare(withoutSub, SUB_BAND, STEADY)).toBeLessThan(0.01);
    // …while the small-speaker band keeps its energy.
    expect(bandEnergy(withoutSub, SMALL_SPEAKER_BAND)).toBeGreaterThan(
      bandEnergy(withSub, SMALL_SPEAKER_BAND) * 0.9,
    );
  });

  it('follows the Soundscape’s low cut', async () => {
    const seconds = STEADY_FROM + 4;
    const neutral = await render(seconds);
    const highCut = await render(seconds, droneOnly, {
      soundscapes: { 'deep-focus': { frequency: { lowCutHz: 120 } } },
    });
    expect(bandShare(highCut, SUB_BAND, STEADY)).toBeLessThan(
      bandShare(neutral, SUB_BAND, STEADY) * 0.1,
    );
  });

  it('fades smoothly to silence when muted', async () => {
    const muteAt = onQuantum(STEADY_FROM + 0.41);
    const silentAfter = (LAYER_LEVEL.smoothingSeconds * 7) / 3;
    const rendered = await render(muteAt + 2, (engine, context) => {
      droneOnly(engine);
      at(context, muteAt, () => engine.setLayerLevel('deep-drone', 0));
    });
    await saveRender(rendered, 'drone-mute');

    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    const silentFrom = muteAt + silentAfter + MASTER_BUS_DELAY_SECONDS;
    assertPeakBelow(rendered, 10 ** (-100 / 20), { from: silentFrom });
  });

  it.each(['deep-drone.sub', 'deep-drone.fifth', 'deep-drone.brightness'] as const)(
    'smooths instantaneous 0↔1 jumps of %s so they never click',
    async (id) => {
      const jumps = [0.03, 0.53, 1.07].map((offset) => STEADY_FROM + offset);
      const rendered = await render(STEADY_FROM + 3, (engine, context) => {
        droneOnly(engine);
        engine.setParameter(id, 0);
        for (const [n, time] of jumps.entries()) {
          at(context, time, () => engine.setParameter(id, n % 2 === 0 ? 1 : 0));
        }
      });
      assertNumericallyClean(rendered);
      assertNoClicks(rendered);
    },
  );
});
