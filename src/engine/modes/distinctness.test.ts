/**
 * Four environments, not one patch (sound design ticket 08). Each flagship Mode is rendered
 * once (seed 1, with its conductor) and described by a few measures: brightness, frequency
 * balance, rate of change, stereo width and event density. Every pair must sit at least a
 * minimum distance apart; the brightness order must hold; every Mode must land on the common
 * loudness target with the limiter idle.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import {
  bandProfile,
  integratedLoudness,
  spectralCentroid,
  stereoImage,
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

const SEED = 1;
const RENDER_SECONDS = 180;
const STEADY_FROM = FADE_IN_SECONDS + 2;
const EVENT_SAMPLE_SECONDS = 1;
/** The common loudness target and its tolerance (sound-design-language.md, Loudness). */
const LOUDNESS_LUFS = { min: -21.5, max: -18.5 };
/** The limiter acts at −1.5 dBFS and the soft clip below −3; under −6 it is idle. */
const IDLE_LIMITER_PEAK_DBFS = -6;
/**
 * Every pair must differ by at least one and a half noticeable steps (`UNIT`) combined.
 * First measurement, 2026-11-28: the closest pair is Deep Focus–Sleep at 1.96 (mostly
 * brightness and low/low-mid balance); the rest are 2.8–7.2.
 */
const MIN_DISTANCE = 1.5;

/** One Mode's measures. */
interface Features {
  /** Spectral centroid, octaves above 100 Hz. */
  readonly brightness: number;
  readonly low: number;
  readonly lowMid: number;
  readonly mid: number;
  /** Level change per minute across 6 s windows, dB/min (log2, so ratios count equally). */
  readonly change: number;
  /** Side-over-mid energy, dB. */
  readonly widthDb: number;
  /** Share of time with at least one texture event sounding. */
  readonly events: number;
}

/**
 * How much of each measure counts as one unit of difference: a step a listener would notice
 * on its own. The distance between two Modes is the Euclidean length of their differences in
 * these units.
 */
const UNIT: Readonly<Record<keyof Features, number>> = {
  brightness: 0.25, // a quarter octave of centroid
  low: 0.1, // ten points of band share
  lowMid: 0.1,
  mid: 0.03, // mid is small in every Mode; three points is already a different colour
  change: 0.5, // half an octave of rate (×1.41)
  widthDb: 3,
  events: 0.2,
};

interface Rendered {
  readonly rendered: AudioBuffer;
  readonly features: Features;
  readonly lufs: number;
  readonly peakDbfs: number;
}

async function renderMode(mode: ModeId): Promise<Rendered> {
  const context = offlineContext(RENDER_SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(SEED),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(mode);
  engine.start();
  let sampled = 0;
  let sounding = 0;
  for (let t = STEADY_FROM; t < RENDER_SECONDS; t += EVENT_SAMPLE_SECONDS) {
    at(context, t, () => {
      sampled++;
      if (engine.getState().events.active > 0) sounding++;
    });
  }
  const rendered = await context.startRendering();
  const window = { from: STEADY_FROM };
  const profile = bandProfile(
    rendered,
    [
      { name: 'low', fromHz: 60, toHz: 250 },
      { name: 'lowMid', fromHz: 250, toHz: 800 },
      { name: 'mid', fromHz: 800, toHz: 4000 },
    ],
    window,
  );
  let peak = 0;
  for (let channel = 0; channel < rendered.numberOfChannels; channel++) {
    for (const sample of rendered.getChannelData(channel)) peak = Math.max(peak, Math.abs(sample));
  }
  const variation = variationOverTime(rendered, 6, window);
  return {
    rendered,
    lufs: integratedLoudness(rendered, window),
    peakDbfs: 20 * Math.log10(peak),
    features: {
      brightness: Math.log2(spectralCentroid(rendered, window) / 100),
      low: profile.low ?? 0,
      lowMid: profile.lowMid ?? 0,
      mid: profile.mid ?? 0,
      change: Math.log2(Math.max(variation.levelChangePerMinuteDb, 1e-3)),
      widthDb: stereoImage(rendered, window).widthDb,
      events: sampled === 0 ? 0 : sounding / sampled,
    },
  };
}

function distance(a: Features, b: Features): number {
  let sum = 0;
  for (const key of Object.keys(UNIT) as (keyof Features)[]) {
    sum += ((a[key] - b[key]) / UNIT[key]) ** 2;
  }
  return Math.sqrt(sum);
}

describe('four distinct environments at one loudness', () => {
  const modes: Partial<Record<ModeId, Rendered>> = {};
  const of = (mode: ModeId): Rendered => {
    const found = modes[mode];
    if (!found) throw new Error(`${mode} was not rendered`);
    return found;
  };

  beforeAll(async () => {
    const results = await Promise.all(MODE_IDS.map(renderMode));
    for (const [i, mode] of MODE_IDS.entries()) {
      const result = results[i];
      if (result) modes[mode] = result;
    }
    const pairs = MODE_IDS.flatMap((a, i) =>
      MODE_IDS.slice(i + 1).map(
        (b) => `${a}–${b} ${distance(of(a).features, of(b).features).toFixed(2)}`,
      ),
    );
    console.info('Mode features', Object.fromEntries(MODE_IDS.map((m) => [m, of(m).features])));
    console.info('Mode distances', pairs);
  }, 300_000);

  it('separates every pair of Modes by at least the minimum distance', () => {
    for (const [i, a] of MODE_IDS.entries()) {
      for (const b of MODE_IDS.slice(i + 1)) {
        expect(distance(of(a).features, of(b).features), `${a} vs ${b}`).toBeGreaterThan(
          MIN_DISTANCE,
        );
      }
    }
  });

  it('keeps the brightness order: Creative brightest, Sleep darkest', () => {
    const brightness = (mode: ModeId) => of(mode).features.brightness;
    const middle = Math.max(brightness('deep-focus'), brightness('relax'));
    const middleLow = Math.min(brightness('deep-focus'), brightness('relax'));
    expect(brightness('creative')).toBeGreaterThan(middle);
    expect(brightness('sleep')).toBeLessThan(middleLow);
  });

  it('lands every Mode on the common loudness target', () => {
    for (const mode of MODE_IDS) {
      expect(of(mode).lufs, mode).toBeGreaterThan(LOUDNESS_LUFS.min);
      expect(of(mode).lufs, mode).toBeLessThan(LOUDNESS_LUFS.max);
    }
  });

  it('leaves the limiter idle in every Mode', () => {
    for (const mode of MODE_IDS) {
      expect(of(mode).peakDbfs, mode).toBeLessThan(IDLE_LIMITER_PEAK_DBFS);
    }
  });
});
