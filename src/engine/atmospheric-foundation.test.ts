/**
 * Atmospheric foundation and the modulation system, through the facade: the bed soloed over
 * several minutes is healthy and gentle, it evolves (filter, level, stereo) without ever
 * changing abruptly, its evolution keeps going long after the first scheduling horizon (so
 * the control clock is ticking on the audio clock), and muting it reaches true silence.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  assertMonoCompatible,
  assertNoClicks,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  assertStereoMovement,
  bandShare,
  levelOverTime,
  MAX_HIGH_BAND_SHARE,
  spectralCentroid,
} from '../testing/audio-assertions.ts';
import { beforeTrim, dry, solo } from '../testing/engine-helpers.ts';
import { at, offlineContext, onQuantum } from '../testing/render-harness.ts';
import { saveRender } from '../testing/wav.ts';
import { MONO_BASS_HZ } from './master-bus.ts';
import {
  createEngine,
  createRandomSource,
  FADE_IN_SECONDS,
  LAYER_IDS,
  LAYER_LEVEL,
  NEUTRAL_SOUNDSCAPE,
  type Engine,
} from './index.ts';

const SEED = 1;
/** Upper bound on the master bus's delay (compressor look-ahead plus oversampling filters). */
const MASTER_BUS_DELAY_SECONDS = 0.03;
const LONG_RENDER_SECONDS = 180;
const STEADY_FROM = FADE_IN_SECONDS + 1;

/** A copy of `buffer` high-passed at `hz` (two Butterworth sections), rendered offline. */
async function highPassed(buffer: AudioBuffer, hz: number): Promise<AudioBuffer> {
  const context = new OfflineAudioContext(2, buffer.length, buffer.sampleRate);
  const source = new AudioBufferSourceNode(context, { buffer });
  const butterworth = 20 * Math.log10(Math.SQRT1_2);
  const [first, second] = [0, 1].map(
    () => new BiquadFilterNode(context, { type: 'highpass', frequency: hz, Q: butterworth }),
  ) as [BiquadFilterNode, BiquadFilterNode];
  source.connect(first).connect(second).connect(context.destination);
  source.start();
  return context.startRendering();
}
/** Windows for "how does it change over time": long enough to average out the pairs' beating. */
const WINDOW_SECONDS = 6;

/** The foundation's own sound: soloed, and without the room for the spectral measurements. */
function foundationOnly(engine: Engine): Engine {
  return dry(solo(engine, 'atmospheric-foundation'), 'atmospheric-foundation');
}

async function render(
  seconds: number,
  setup: (engine: Engine, context: OfflineAudioContext) => void = foundationOnly,
  seed = SEED,
): Promise<AudioBuffer> {
  const context = offlineContext(seconds);
  const engine = createEngine({ context, random: createRandomSource(seed) });
  setup(engine, context);
  engine.start();
  return context.startRendering();
}

const centroids = (rendered: AudioBuffer) =>
  levelOverTime(rendered, WINDOW_SECONDS, { from: STEADY_FROM }).map(({ from, to }) =>
    spectralCentroid(rendered, { from, to }),
  );

describe('atmospheric foundation, soloed for three minutes', () => {
  let rendered: AudioBuffer;

  beforeAll(async () => {
    rendered = await render(LONG_RENDER_SECONDS);
    await saveRender(rendered, `foundation-seed-${SEED}-${LONG_RENDER_SECONDS}s`);
  });

  it('is healthy: no clicks, NaN, denormals or dropouts, and sits well under the pad', () => {
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1 });
    // A bed, not a lead: no louder than the pad's −20 dBFS peaks before the master trim
    // (measured −22 to −26 dBFS over five Seeds).
    assertPeakBelow(rendered, beforeTrim(-20));
  });

  it('is dark and warm: no harsh highs, little sub-bass', () => {
    assertSpectralBalance(
      rendered,
      { high: { max: MAX_HIGH_BAND_SHARE / 10 } },
      { from: STEADY_FROM },
    );
    expect(bandShare(rendered, { toHz: 60 }, { from: STEADY_FROM })).toBeLessThan(0.01);
  });

  it('evolves its filter measurably, never abruptly', () => {
    const series = centroids(rendered);
    const spread = Math.max(...series) / Math.min(...series);
    const steps = series.slice(1).map((value, i) => Math.abs(value / (series[i] ?? value) - 1));
    // Over three minutes the brightness moves by at least a tenth (a dark bed's centroid moves
    // far less than its cutoff: the fundamentals dominate)…
    expect(spread).toBeGreaterThan(1.1);
    // …but never more than 12% between neighbouring 6 s windows.
    expect(Math.max(...steps)).toBeLessThan(0.12);
  });

  it('keeps evolving long after the first scheduling horizon (the control clock is ticking)', () => {
    // The bank schedules 12 s ahead; without ticks during the render it would freeze there.
    const late = centroids(rendered).slice(-10);
    expect(Math.max(...late) / Math.min(...late)).toBeGreaterThan(1.03);
  });

  it('breathes in level within a narrow band', () => {
    const levels = levelOverTime(rendered, WINDOW_SECONDS, { from: STEADY_FROM }).map(
      ({ rms }) => 20 * Math.log10(rms),
    );
    const steps = levels.slice(1).map((level, i) => Math.abs(level - (levels[i] ?? level)));
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThan(1);
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(8);
    expect(Math.max(...steps)).toBeLessThan(2);
  });

  it('moves in stereo and stays mono-compatible', async () => {
    // The master bus centres everything below MONO_BASS_HZ by design, so the movement is
    // measured above it, where the image is free to move.
    assertStereoMovement(await highPassed(rendered, MONO_BASS_HZ), 1, WINDOW_SECONDS, {
      from: STEADY_FROM,
    });
    assertMonoCompatible(rendered, 1.5, { from: STEADY_FROM });
  });
});

describe('atmospheric foundation controls', () => {
  it('fades to silence when muted, within the level smoothing, without a click', async () => {
    const muteAt = onQuantum(STEADY_FROM + 0.37);
    // A glide to 0 is exactly 0 after 7 time constants (smoothing × 7/3).
    const silentAfter = (LAYER_LEVEL.smoothingSeconds * 7) / 3;
    const rendered = await render(muteAt + 2, (engine, context) => {
      foundationOnly(engine);
      at(context, muteAt, () => engine.setLayerLevel('atmospheric-foundation', 0));
    });
    await saveRender(rendered, 'foundation-mute');

    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoSilence(rendered, { from: 0.1, to: muteAt + LAYER_LEVEL.smoothingSeconds / 2 });
    // Inaudible once the gain has reached 0 and the master bus has passed it on (its ~15 ms
    // delay plus filter ring-down)…
    const silentFrom = muteAt + silentAfter + MASTER_BUS_DELAY_SECONDS;
    assertPeakBelow(rendered, 10 ** (-100 / 20), { from: silentFrom });
    // …and far below any playback system's noise floor soon after. (Exact digital zero is
    // guaranteed after a stop, by the master bus's output gate; a muted Layer only needs to be
    // inaudible: what is left is the bus filters' ring-down near float32 resolution.)
    assertPeakBelow(rendered, 10 ** (-120 / 20), { from: silentFrom + 0.5 });
  });

  it(
    'keeps its shimmer at movement 0, never phase-locked louder',
    { timeout: 120_000 },
    async () => {
      const loudness = (rendered: AudioBuffer) =>
        assertRmsWithin(rendered, {}, { from: STEADY_FROM });
      const movement = (value: number) =>
        render(STEADY_FROM + 120, (engine) => {
          foundationOnly(engine);
          engine.setParameter('atmospheric-foundation.movement', value);
        });
      const still = await movement(0);
      const calm = await movement(0.15);
      // The pairs beat at the floor rate, not stopped: with the routes stilled, short windows
      // see the shimmer (ticket 13).
      const shimmer = levelOverTime(still, 6, { from: STEADY_FROM }).map(({ rms }) => rms);
      expect(Math.max(...shimmer) / Math.min(...shimmer)).toBeGreaterThan(1.05);
      // No phase lock: 0 is no louder than Sleep's designed 0.15, where the old pairs locked
      // and summed 2.6 dB louder. The routes alone differ.
      expect(20 * Math.log10(loudness(still) / loudness(calm))).toBeLessThan(1);
    },
  );

  it('opens up with brightness and narrows with width', async () => {
    const window = { from: STEADY_FROM, to: STEADY_FROM + 4 };
    const with_ = (id: 'brightness' | 'width', value: number) =>
      render(STEADY_FROM + 4, (engine) => {
        foundationOnly(engine);
        engine.setParameter('atmospheric-foundation.movement', 0);
        engine.setParameter(`atmospheric-foundation.${id}`, value);
      });
    expect(spectralCentroid(await with_('brightness', 1), window)).toBeGreaterThan(
      spectralCentroid(await with_('brightness', 0), window) * 1.5,
    );
    const side = (rendered: AudioBuffer) => {
      const [l, r] = [rendered.getChannelData(0), rendered.getChannelData(1)];
      let s = 0;
      for (let i = Math.round(STEADY_FROM * rendered.sampleRate); i < l.length; i++) {
        s += ((l[i] ?? 0) - (r[i] ?? 0)) ** 2;
      }
      return s;
    };
    expect(side(await with_('width', 0))).toBeLessThan(side(await with_('width', 1)) * 0.01);
  });
});

describe('engine snapshot: movement and activity', () => {
  it('reports how much each Layer is sounding, from its level and fade', () => {
    const context = offlineContext(1);
    const engine = createEngine({ context, random: createRandomSource(SEED) });
    expect(Object.values(engine.getState().activity)).toEqual(LAYER_IDS.map(() => 0));
    engine.setLayerLevel('harmonic-pad', 0);
    engine.start();
    // Fading in from 0 at the moment of the start.
    expect(engine.getState().activity['atmospheric-foundation']).toBe(0);
    expect(engine.getState().activity['harmonic-pad']).toBe(0);
  });

  it('reports slow movement that changes over time and stays in the variation range', async () => {
    const context = offlineContext(90);
    const engine = createEngine({ context, random: createRandomSource(SEED) });
    engine.setLayerLevel('harmonic-pad', 0);
    engine.start();
    const samples: ReturnType<Engine['getState']>[] = [];
    for (const time of [10, 30, 50, 70, 89])
      at(context, time, () => samples.push(engine.getState()));
    await context.startRendering();

    const [first, ...rest] = samples;
    expect(first?.activity['atmospheric-foundation']).toBe(1);
    expect(first?.activity['harmonic-pad']).toBe(0);
    const { brightness, swellDb } = NEUTRAL_SOUNDSCAPE.variation;
    const halfRange = (brightness.max - brightness.min) / 2;
    for (const { movement } of samples) {
      expect(movement.phase).toBeGreaterThanOrEqual(0);
      expect(movement.phase).toBeLessThan(1);
      expect(Math.abs(movement.brightness)).toBeLessThanOrEqual(halfRange + 1e-9);
      expect(movement.swellDb).toBeGreaterThanOrEqual(swellDb.min - 1e-6);
      expect(movement.swellDb).toBeLessThanOrEqual(swellDb.max + 1e-6);
    }
    expect(new Set(rest.map(({ movement }) => movement.phase)).size).toBe(rest.length);
    expect(
      new Set(samples.map(({ movement }) => movement.brightness.toFixed(4))).size,
    ).toBeGreaterThan(2);
  });

  it('renders the evolving foundation sample-identically for the same Seed', async () => {
    const a = await render(40);
    const b = await render(40);
    expect(a.getChannelData(1).every((sample, i) => sample === b.getChannelData(1)[i])).toBe(true);
  });
});
