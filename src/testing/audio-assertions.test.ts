import { describe, expect, it } from 'vitest';
import {
  assertBandProfileWithin,
  assertIntegratedLoudnessWithin,
  assertMonoCompatible,
  assertNoClicks,
  assertNoPeriodicity,
  assertNoRepetition,
  assertNoResonance,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  assertStereoCorrelationAbove,
  assertStereoMovement,
  assertStereoWidthWithin,
  assertVariationWithin,
  bandProfile,
  bandShare,
  roughness,
  integratedLoudness,
  levelOverTime,
  MAX_HIGH_BAND_SHARE,
  MIN_AUDIBLE_PATTERN_DEPTH,
  monoLossDb,
  repetition,
  shortTermLoudness,
  spectralCentroid,
  spectralCentroidOverTime,
  spectralTilt,
  spectralTiltOverTime,
  stereoImage,
  variationOverTime,
} from './audio-assertions.ts';
import { SAMPLE_RATE } from './render-harness.ts';

/** Build a stereo buffer whose two channels both follow `sample(t)` (t in seconds). */
function signal(seconds: number, sample: (t: number, i: number) => number): AudioBuffer {
  const length = Math.round(seconds * SAMPLE_RATE);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: SAMPLE_RATE });
  const data = new Float32Array(length);
  for (let i = 0; i < length; i++) data[i] = sample(i / SAMPLE_RATE, i);
  buffer.copyToChannel(data, 0);
  buffer.copyToChannel(data, 1);
  return buffer;
}

const sine = (frequency: number, amplitude: number) => (t: number) =>
  amplitude * Math.sin(2 * Math.PI * frequency * t);

/** Deterministic uniform noise in [-amplitude, amplitude] (mulberry32). */
function noise(amplitude: number, seed = 1) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ (state >>> 15), 1 | state);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return amplitude * (2 * (((x ^ (x >>> 14)) >>> 0) / 4294967296) - 1);
  };
}

/** The known-good reference: a quiet 220 Hz sine, like the tracer tone. */
const clean = () => signal(2, sine(220, 0.1));

describe('assertPeakBelow', () => {
  it('passes on a quiet clean sine', () => {
    expect(() => assertPeakBelow(clean(), 0.5)).not.toThrow();
  });

  it('fails on a clipped sine', () => {
    const clipped = signal(2, (t) => Math.max(-1, Math.min(1, sine(220, 1.6)(t))));
    expect(() => assertPeakBelow(clipped, 0.5)).toThrow(/peak/i);
  });

  it('only looks inside the given time window', () => {
    const loudTail = signal(2, (t) => (t < 1 ? sine(220, 0.1)(t) : sine(220, 0.9)(t)));
    expect(() => assertPeakBelow(loudTail, 0.5, { to: 1 })).not.toThrow();
    expect(() => assertPeakBelow(loudTail, 0.5, { from: 1 })).toThrow(/peak/i);
  });
});

describe('assertRmsWithin', () => {
  // A sine's RMS is its amplitude / sqrt(2): 0.1 -> 0.0707.
  it('passes when the level sits inside the range', () => {
    expect(assertRmsWithin(clean(), { min: 0.06, max: 0.08 })).toBeCloseTo(0.0707, 3);
  });

  it('fails when the signal is too loud', () => {
    expect(() => assertRmsWithin(signal(2, sine(220, 0.5)), { min: 0.06, max: 0.08 })).toThrow(
      /RMS/,
    );
  });

  it('fails when the signal is too quiet', () => {
    expect(() => assertRmsWithin(signal(2, sine(220, 0.01)), { min: 0.06, max: 0.08 })).toThrow(
      /RMS/,
    );
  });

  it('measures only the given window', () => {
    const fadeIn = signal(2, (t) => (t < 1 ? 0 : sine(220, 0.1)(t)));
    expect(() => assertRmsWithin(fadeIn, { min: 0.06 }, { from: 1 })).not.toThrow();
    expect(() => assertRmsWithin(fadeIn, { min: 0.06 }, { to: 1 })).toThrow(/RMS/);
  });
});

describe('assertNoClicks', () => {
  it('passes on a clean sine', () => {
    expect(() => assertNoClicks(clean())).not.toThrow();
  });

  it('passes on steady broadband noise, which is busy but has no isolated transient', () => {
    expect(() => assertNoClicks(signal(2, noise(0.05)))).not.toThrow();
  });

  it('passes on a loud, bright but smooth tone', () => {
    expect(() => assertNoClicks(signal(2, sine(2000, 0.3)))).not.toThrow();
  });

  it('fails on a single-sample click injected into a sine', () => {
    const clicked = signal(2, (t, i) => sine(220, 0.1)(t) + (i === 50_017 ? 0.05 : 0));
    expect(() => assertNoClicks(clicked)).toThrow(/click.*1\.04/i);
  });

  it('fails on a hard cut-off mid-waveform', () => {
    // 1.0012 s is a quarter of the way through a 220 Hz cycle: the sine is near its peak.
    const cut = signal(2, (t) => (t < 1.0012 ? sine(220, 0.1)(t) : 0));
    expect(() => assertNoClicks(cut)).toThrow(/click/i);
  });

  it('fails on a click riding on top of noise when it stands out from it', () => {
    const makeNoise = noise(0.01);
    const clicked = signal(2, (_, i) => makeNoise() + (i === 70_000 ? 0.3 : 0));
    expect(() => assertNoClicks(clicked)).toThrow(/click/i);
  });
});

describe('assertNumericallyClean', () => {
  it('passes on a clean sine, including its exact zeros', () => {
    expect(() =>
      assertNumericallyClean(signal(2, (t, i) => (i < 100 ? 0 : sine(220, 0.1)(t)))),
    ).not.toThrow();
  });

  it('fails on a single NaN sample', () => {
    const broken = signal(2, (t, i) => (i === 30_000 ? NaN : sine(220, 0.1)(t)));
    expect(() => assertNumericallyClean(broken)).toThrow(/NaN.*0\.625/);
  });

  it('fails on an infinite sample', () => {
    const broken = signal(2, (t, i) => (i === 30_000 ? -Infinity : sine(220, 0.1)(t)));
    expect(() => assertNumericallyClean(broken)).toThrow(/infinite/i);
  });

  it('fails on a denormal sample, the tail of an undamped feedback decay', () => {
    // 1e-40 is below float32's smallest normal value (about 1.18e-38) but still non-zero.
    const broken = signal(2, (t, i) => (i === 30_000 ? 1e-40 : sine(220, 0.1)(t)));
    expect(() => assertNumericallyClean(broken)).toThrow(/denormal/i);
  });
});

describe('assertNoSilence', () => {
  it('passes on a continuous clean sine', () => {
    expect(() => assertNoSilence(clean())).not.toThrow();
  });

  it('fails on a 200 ms dropout, reporting where it starts', () => {
    const gapped = signal(2, (t) => (t >= 1.2 && t < 1.4 ? 0 : sine(220, 0.1)(t)));
    expect(() => assertNoSilence(gapped)).toThrow(/silen.*1\.2/i);
  });

  it('fails on a render that is silent throughout', () => {
    expect(() => assertNoSilence(signal(2, () => 0))).toThrow(/silen/i);
  });

  it('ignores silence outside the window, such as before a fade-in starts', () => {
    const lateStart = signal(2, (t) => (t < 0.5 ? 0 : sine(220, 0.1)(t)));
    expect(() => assertNoSilence(lateStart, { from: 0.5 })).not.toThrow();
  });
});

describe('assertSpectralBalance', () => {
  it('reports a 220 Hz tone as almost entirely low-band energy', () => {
    const balance = assertSpectralBalance(clean(), { low: { min: 0.95 } });
    expect(balance.low + balance.mid + balance.high).toBeCloseTo(1, 6);
  });

  it('reports a 1 kHz tone as mid-band energy', () => {
    expect(() =>
      assertSpectralBalance(signal(2, sine(1000, 0.1)), { mid: { min: 0.95 } }),
    ).not.toThrow();
  });

  it('passes the clean tone against the default harshness limit', () => {
    expect(() =>
      assertSpectralBalance(clean(), { high: { max: MAX_HIGH_BAND_SHARE } }),
    ).not.toThrow();
  });

  it('fails on a harsh 8 kHz tone', () => {
    expect(() =>
      assertSpectralBalance(signal(2, sine(8000, 0.1)), { high: { max: MAX_HIGH_BAND_SHARE } }),
    ).toThrow(/high/i);
  });

  it('fails on white noise, which puts most of its energy in the high band', () => {
    expect(() =>
      assertSpectralBalance(signal(2, noise(0.05)), { high: { max: MAX_HIGH_BAND_SHARE } }),
    ).toThrow(/high/i);
  });

  it('fails when a band falls short of its minimum', () => {
    expect(() => assertSpectralBalance(signal(2, sine(1000, 0.1)), { low: { min: 0.3 } })).toThrow(
      /low/i,
    );
  });
});

describe('spectralCentroid', () => {
  it('reports a pure tone at its own frequency', () => {
    expect(spectralCentroid(clean())).toBeCloseTo(220, -1);
    expect(spectralCentroid(signal(2, sine(1000, 0.1)))).toBeCloseTo(1000, -1);
  });

  it('lands between two equal-power tones, at their mean', () => {
    const pair = signal(2, (t) => sine(200, 0.1)(t) + sine(800, 0.1)(t));
    expect(spectralCentroid(pair)).toBeCloseTo(500, -1);
  });

  it('is 0 for silence', () => {
    expect(spectralCentroid(signal(1, () => 0))).toBe(0);
  });
});

describe('roughness', () => {
  const dyad = (low: number, high: number, amplitude = 0.1) =>
    signal(2, (t) => sine(low, amplitude)(t) + sine(high, amplitude)(t));

  it('reads a minor second far rougher than a fifth, and a lone tone as smooth', () => {
    const second = roughness(dyad(220, 220 * (16 / 15)));
    const fifth = roughness(dyad(220, 330));
    expect(second).toBeGreaterThan(fifth * 5);
    expect(roughness(signal(2, sine(220, 0.1)))).toBeLessThan(fifth);
  });

  it('describes intervals, not level', () => {
    const loud = roughness(dyad(220, 234.7, 0.2));
    const quiet = roughness(dyad(220, 234.7, 0.02));
    expect(Math.abs(loud - quiet) / loud).toBeLessThan(0.05);
  });
});

describe('bandShare', () => {
  it('puts a 40 Hz tone below 60 Hz and a 220 Hz tone above it', () => {
    expect(bandShare(signal(2, sine(40, 0.1)), { toHz: 60 })).toBeGreaterThan(0.95);
    expect(bandShare(clean(), { toHz: 60 })).toBeLessThan(0.01);
    // A fundamental just above the edge stays out of it (12 Hz bins put 65 Hz in the 58.6 Hz bin).
    expect(bandShare(signal(2, sine(65.41, 0.1)), { toHz: 60 })).toBeLessThan(0.02);
  });

  it('splits two equal-power tones evenly', () => {
    const pair = signal(2, (t) => sine(40, 0.1)(t) + sine(400, 0.1)(t));
    expect(bandShare(pair, { toHz: 100 })).toBeCloseTo(0.5, 2);
    expect(bandShare(pair, { fromHz: 100 })).toBeCloseTo(0.5, 2);
  });
});

describe('levelOverTime', () => {
  it('reports RMS and peak per consecutive window', () => {
    // 0.1 amplitude for the first second, 0.4 for the second: RMS of a sine is amplitude/√2.
    const step = signal(2, (t) => (t < 1 ? sine(250, 0.1)(t) : sine(250, 0.4)(t)));
    const series = levelOverTime(step, 0.5);

    expect(series.map(({ from, to }) => [from, to])).toEqual([
      [0, 0.5],
      [0.5, 1],
      [1, 1.5],
      [1.5, 2],
    ]);
    const rms = series.map((w) => w.rms);
    const peak = series.map((w) => w.peak);
    [0.1, 0.1, 0.4, 0.4].forEach((amplitude, i) => {
      expect(rms[i]).toBeCloseTo(amplitude / Math.SQRT2, 4);
      expect(peak[i]).toBeCloseTo(amplitude, 3);
    });
  });

  it('covers only the given span and drops a trailing partial window', () => {
    const series = levelOverTime(clean(), 0.3, { from: 0.5, to: 1.5 });
    expect(series.map(({ from }) => from)).toEqual([0.5, 0.8, 1.1]);
    expect(series.at(-1)?.to).toBeCloseTo(1.4, 9);
  });

  it('reports exact zeros for silence', () => {
    const silent = signal(1, () => 0);
    expect(levelOverTime(silent, 0.25).every((w) => w.rms === 0 && w.peak === 0)).toBe(true);
  });
});

/** A stereo buffer with independent left and right signals. */
function stereo(
  seconds: number,
  left: (t: number, i: number) => number,
  right: (t: number, i: number) => number,
): AudioBuffer {
  const length = Math.round(seconds * SAMPLE_RATE);
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: SAMPLE_RATE });
  buffer.copyToChannel(
    Float32Array.from({ length }, (_, i) => left(i / SAMPLE_RATE, i)),
    0,
  );
  buffer.copyToChannel(
    Float32Array.from({ length }, (_, i) => right(i / SAMPLE_RATE, i)),
    1,
  );
  return buffer;
}

describe('assertMonoCompatible', () => {
  it('passes identical channels with no loss', () => {
    expect(assertMonoCompatible(clean())).toBeCloseTo(0, 6);
  });

  it('measures independent channels at about 3 dB, the limit', () => {
    const wide = stereo(2, noise(0.1, 1), noise(0.1, 2));
    expect(monoLossDb(wide)).toBeGreaterThan(2.7);
    expect(monoLossDb(wide)).toBeLessThan(3.3);
  });

  it('fails when part of the image is in anti-phase', () => {
    const tone = sine(220, 0.1);
    const phasey = stereo(
      2,
      (t) => tone(t),
      (t) => -0.8 * tone(t),
    );
    expect(() => assertMonoCompatible(phasey)).toThrow(/mono/i);
  });
});

describe('assertStereoMovement', () => {
  it('passes a sound panning slowly from side to side', () => {
    const tone = sine(220, 0.1);
    const pan = (t: number) => 0.5 + 0.4 * Math.sin(2 * Math.PI * 0.1 * t);
    const panning = stereo(
      10,
      (t) => tone(t) * pan(t),
      (t) => tone(t) * (1 - pan(t)),
    );
    expect(assertStereoMovement(panning, 3, 1)).toBeGreaterThan(3);
  });

  it('fails a frozen image, even an off-centre one', () => {
    const tone = sine(220, 0.1);
    const frozen = stereo(
      10,
      (t) => tone(t),
      (t) => 0.5 * tone(t),
    );
    expect(() => assertStereoMovement(frozen, 0.5, 1)).toThrow(/stereo/i);
  });
});

describe('assertNoPeriodicity', () => {
  const lags = { min: 0.25, max: 3 };

  it('passes steady noise and a slowly swelling tone', () => {
    expect(() => assertNoPeriodicity(signal(12, noise(0.1)), lags)).not.toThrow();
    const tone = sine(220, 0.1);
    const swelling = signal(12, (t) => tone(t) * (1 + 0.5 * Math.sin(2 * Math.PI * 0.05 * t)));
    expect(() => assertNoPeriodicity(swelling, lags)).not.toThrow();
  });

  it('fails a decaying echo every 0.8 s', () => {
    const source = noise(0.1);
    const echoing = signal(12, (t) => source() * (0.2 + Math.exp(-((t % 0.8) / 0.08))));
    expect(() => assertNoPeriodicity(echoing, lags)).toThrow(/repeats every 0\.80s/);
  });

  it('ignores a regular ripple too shallow to hear', () => {
    const source = noise(0.1);
    const ripple = signal(12, (t) => source() * (1 + 0.01 * Math.sin(2 * Math.PI * 1.25 * t)));
    expect(assertNoPeriodicity(ripple, lags).depth).toBeLessThan(MIN_AUDIBLE_PATTERN_DEPTH);
  });
});

describe('assertNoResonance', () => {
  /** Noise through a band-pass of quality `q` at 1 kHz, mixed with some of the noise itself. */
  async function filteredNoise(q: number | null): Promise<AudioBuffer> {
    const context = new OfflineAudioContext({
      numberOfChannels: 2,
      length: SAMPLE_RATE * 4,
      sampleRate: SAMPLE_RATE,
    });
    const source = new AudioBufferSourceNode(context, { buffer: signal(4, noise(0.3)) });
    if (q === null) {
      source.connect(context.destination);
    } else {
      const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 1000, Q: q });
      const dryPath = new GainNode(context, { gain: 0.3 });
      source.connect(filter).connect(context.destination);
      source.connect(dryPath).connect(context.destination);
    }
    source.start();
    return context.startRendering();
  }

  it('passes plain noise and broadly coloured noise (Q 1)', async () => {
    expect(() => assertNoResonance(signal(4, noise(0.1)))).not.toThrow();
    const coloured = await filteredNoise(1);
    expect(() => assertNoResonance(coloured)).not.toThrow();
  });

  it('fails noise through a ringing filter (Q 30), naming the frequency', async () => {
    const ringing = await filteredNoise(30);
    expect(() => assertNoResonance(ringing)).toThrow(/Resonant peak at (9|10)\d\d Hz/);
  });
});

describe('bandProfile and assertBandProfileWithin', () => {
  const bands = [
    { name: 'low', toHz: 250 },
    { name: 'mid', fromHz: 250, toHz: 4000 },
    { name: 'high', fromHz: 4000 },
  ];

  it('reports a 220 Hz tone as low-band energy', () => {
    const profile = bandProfile(clean(), bands);
    expect(profile.low).toBeGreaterThan(0.95);
    expect(profile.high).toBeLessThan(0.01);
  });

  it('passes a target and fails a mismatched target', () => {
    expect(() =>
      assertBandProfileWithin(clean(), [{ name: 'low', toHz: 250, share: { min: 0.9 } }]),
    ).not.toThrow();
    expect(() =>
      assertBandProfileWithin(clean(), [{ name: 'high', fromHz: 4000, share: { min: 0.1 } }]),
    ).toThrow(/Band high/);
  });

  it('fails a too-bright signal against a dark profile', () => {
    expect(() =>
      assertBandProfileWithin(signal(2, sine(8000, 0.1)), [
        { name: 'low', toHz: 250, share: { min: 0.3 } },
      ]),
    ).toThrow(/Band low/);
  });
});

describe('spectralCentroidOverTime', () => {
  it('tracks a brightness step across windows', () => {
    const stepped = signal(4, (t) => {
      const frequency = t < 2 ? 220 : 880;
      return 0.1 * Math.sin(2 * Math.PI * frequency * t);
    });
    const series = spectralCentroidOverTime(stepped, 1);
    expect(series).toHaveLength(4);
    expect(series[0]?.centroidHz).toBeCloseTo(220, -1);
    expect(series[3]?.centroidHz).toBeCloseTo(880, -1);
  });

  it('covers only the given span and drops a trailing partial window', () => {
    const series = spectralCentroidOverTime(clean(), 0.3, { from: 0.5, to: 1.5 });
    expect(series.map(({ from }) => from)).toEqual([0.5, 0.8, 1.1]);
    expect(series.at(-1)?.to).toBeCloseTo(1.4, 9);
  });
});

describe('spectralTilt', () => {
  it('reports white noise as flat', () => {
    expect(Math.abs(spectralTilt(signal(10, noise(0.1))))).toBeLessThan(1.5);
  });

  it('reports brown noise as falling at roughly 6 dB per octave', () => {
    const white = noise(0.1, 3);
    let brown = 0;
    const brownNoise = signal(10, () => {
      brown = 0.995 * brown + white();
      return brown;
    });
    expect(spectralTilt(brownNoise)).toBeLessThan(-4);
  });

  it('reports differentiated noise as rising', () => {
    const white = noise(0.1, 4);
    let previous = 0;
    const bright = signal(10, () => {
      const value = white();
      const difference = value - previous;
      previous = value;
      return difference;
    });
    expect(spectralTilt(bright)).toBeGreaterThan(3);
  });

  it('tracks a signal that becomes darker over time', () => {
    const white = noise(0.1, 21);
    let lowPassed = 0;
    const darkening = signal(12, (t) => {
      const cutoff = t < 6 ? 1 : 0.01;
      lowPassed += cutoff * (white() - lowPassed);
      return lowPassed;
    });
    const series = spectralTiltOverTime(darkening, 3);
    expect(series).toHaveLength(4);
    expect(series[0]?.tiltDbPerOctave).toBeGreaterThan((series[3]?.tiltDbPerOctave ?? 0) + 2);
  });
});

describe('loudness', () => {
  it('reports short-term windows for a steady tone', () => {
    const series = shortTermLoudness(signal(8, sine(1000, 0.1)), 3);
    expect(series).toHaveLength(2);
    expect(series[0]?.lufs).toBeGreaterThan(-30);
    expect(series[1]?.lufs).toBeCloseTo(series[0]?.lufs ?? 0, 1);
  });

  it('rises about 6 LU when the level doubles', () => {
    const quiet = integratedLoudness(signal(6, sine(1000, 0.05)));
    const loud = integratedLoudness(signal(6, sine(1000, 0.1)));
    expect(loud - quiet).toBeCloseTo(6.02, 0);
  });

  it('weights low frequencies down: the same amplitude at 100 Hz reads below 1 kHz', () => {
    const low = integratedLoudness(signal(6, sine(100, 0.1)));
    const mid = integratedLoudness(signal(6, sine(1000, 0.1)));
    expect(mid - low).toBeGreaterThan(1.5);
  });

  it('gates near-silence out of integrated loudness', () => {
    const loudOnly = integratedLoudness(signal(4, sine(1000, 0.1)));
    const withSilence = integratedLoudness(
      signal(8, (t) => {
        const amplitude = t < 4 ? 0.1 : 1e-4;
        return amplitude * Math.sin(2 * Math.PI * 1000 * t);
      }),
    );
    expect(withSilence).toBeCloseTo(loudOnly, 0);
  });

  it('is silent (-Infinity) for silence and fails a target', () => {
    expect(integratedLoudness(signal(2, () => 0))).toBe(-Infinity);
    expect(() => assertIntegratedLoudnessWithin(clean(), { min: -10, max: -5 })).toThrow(
      /loudness/i,
    );
  });
});

describe('stereoImage', () => {
  it('reports identical channels as mono', () => {
    const image = stereoImage(clean());
    expect(image.widthDb).toBe(-Infinity);
    expect(image.correlation).toBeCloseTo(1, 5);
  });

  it('reports independent channels as wide and uncorrelated', () => {
    const wide = stereo(4, noise(0.1, 1), noise(0.1, 2));
    const image = stereoImage(wide);
    expect(image.widthDb).toBeGreaterThan(-1.5);
    expect(image.widthDb).toBeLessThan(1.5);
    expect(Math.abs(image.correlation)).toBeLessThan(0.1);
    expect(() => assertStereoWidthWithin(wide, { min: -1.5, max: 1.5 })).not.toThrow();
  });

  it('fails an anti-phase pair: unbounded width and correlation -1', () => {
    const tone = sine(220, 0.1);
    const antiPhase = stereo(
      4,
      (t) => tone(t),
      (t) => -tone(t),
    );
    const image = stereoImage(antiPhase);
    expect(image.correlation).toBeCloseTo(-1, 5);
    expect(image.widthDb).toBe(Infinity);
    expect(() => assertStereoCorrelationAbove(antiPhase, 0)).toThrow(/phase|correlation/i);
    expect(() => assertStereoWidthWithin(antiPhase, { max: 6 })).toThrow(/width/i);
  });

  it('fails a frozen mono image when width is required', () => {
    expect(() => assertStereoWidthWithin(clean(), { min: 3 })).toThrow(/width/i);
  });
});

describe('variationOverTime', () => {
  it('reads zero for a static tone', () => {
    const variation = variationOverTime(clean(), 1);
    expect(variation.levelChangePerMinuteDb).toBeCloseTo(0, 6);
    expect(variation.centroidChangePerMinuteHz).toBeCloseTo(0, 6);
  });

  it('measures slow level movement, and a static tone fails the minimum', () => {
    const breathing = signal(
      20,
      (t) => 0.1 * (1.5 + 0.5 * Math.sin(2 * Math.PI * 0.05 * t)) * Math.sin(2 * Math.PI * 220 * t),
    );
    const variation = assertVariationWithin(breathing, { levelChangePerMinute: { min: 0.05 } }, 4);
    expect(variation.levelChangePerMinuteDb).toBeGreaterThan(0.05);
    expect(() =>
      assertVariationWithin(clean(), { levelChangePerMinute: { min: 0.05 } }, 1),
    ).toThrow(/Level change/);
  });

  it('measures brightness movement', () => {
    // A steady 220 Hz tone plus a 2200 Hz tone that swells slowly: the centroid moves.
    const sweeping = signal(
      20,
      (t) =>
        0.05 * Math.sin(2 * Math.PI * 220 * t) +
        0.05 * (1 + Math.sin(2 * Math.PI * 0.05 * t)) * Math.sin(2 * Math.PI * 2200 * t),
    );
    const variation = assertVariationWithin(sweeping, { centroidChangePerMinute: { min: 1 } }, 4);
    expect(variation.centroidChangePerMinuteHz).toBeGreaterThan(1);
  });

  it('fails a signal whose level changes too fast', () => {
    const step = signal(4, (t) => (t < 2 ? 0.02 : 0.4) * Math.sin(2 * Math.PI * 220 * t));
    expect(() => assertVariationWithin(step, { levelChangePerMinute: { max: 100 } }, 2)).toThrow(
      /Level change/,
    );
  });
});

describe('assertNoRepetition', () => {
  const options = { windowSeconds: 4, hopSeconds: 2, minLagSeconds: 6, maxLagSeconds: 36 };

  /** A segment with tonal content and a slow internal contour, looped exactly. */
  function looped(seconds: number, segmentSeconds: number): AudioBuffer {
    const length = Math.round(segmentSeconds * SAMPLE_RATE);
    const segment = Float32Array.from({ length }, (_, i) => {
      const t = i / SAMPLE_RATE;
      const tone =
        0.05 * Math.sin(2 * Math.PI * 110 * t) +
        0.03 * Math.sin(2 * Math.PI * 165 * t) +
        0.02 * Math.sin(2 * Math.PI * 220 * t);
      return tone * (0.6 + 0.4 * Math.sin((2 * Math.PI * i) / length));
    });
    return signal(seconds, (_, i) => segment[i % length] ?? 0);
  }

  /** Non-repeating texture: low-passed noise whose level and cutoff take a random walk. */
  function evolvingNoise(seconds: number, seed: number): AudioBuffer {
    const random = noise(1, seed);
    let level = 0.12;
    let cutoff = 0.01;
    let lowPassed = 0;
    let nextChange = 0;
    return signal(seconds, (t) => {
      if (t >= nextChange) {
        level = Math.min(0.3, Math.max(0.06, level + 0.02 * (random() * 2 - 1)));
        cutoff = Math.min(0.06, Math.max(0.002, cutoff + 0.01 * (random() * 2 - 1)));
        nextChange += 0.5;
      }
      lowPassed += cutoff * (random() - lowPassed);
      return lowPassed * level;
    });
  }

  it('flags an exact loop', () => {
    const render = looped(72, 12);
    expect(repetition(render, options).correlation).toBeGreaterThan(0.97);
    expect(() => assertNoRepetition(render, options)).toThrow(/loops/);
  });

  it('still flags a near-exact loop with a little noise on it', () => {
    const loop = looped(72, 12).getChannelData(0);
    const random = noise(0.0005, 11);
    const noisy = signal(72, (_, i) => (loop[i] ?? 0) + random());
    expect(() => assertNoRepetition(noisy, options)).toThrow(/loops/);
  });

  it('passes a slowly evolving, non-repeating texture', () => {
    expect(() => assertNoRepetition(evolvingNoise(72, 5), options)).not.toThrow();
  });

  it('passes a steady tone with no pattern to repeat', () => {
    expect(() => assertNoRepetition(signal(72, sine(220, 0.1)), options)).not.toThrow();
  });
});

describe('true peak (QA, handoff 7)', () => {
  it('finds an inter-sample over that the sample peak misses', async () => {
    const { truePeak, assertTruePeakBelow, assertPeakBelow } =
      await import('./audio-assertions.ts');
    // A quarter-rate sine at 45°: every sample sits at ±0.707, the waveform reaches ±1.
    const over = signal(0.5, (t) => Math.sin(2 * Math.PI * (SAMPLE_RATE / 4) * t + Math.PI / 4));
    assertPeakBelow(over, 0.72);
    expect(truePeak(over)).toBeGreaterThan(0.97);
    expect(() => assertTruePeakBelow(over, 10 ** (-1 / 20))).toThrow(/True peak/);
  });

  it('agrees with the sample peak on smooth, low signals', async () => {
    const { truePeak } = await import('./audio-assertions.ts');
    const low = signal(0.5, (t) => 0.5 * Math.sin(2 * Math.PI * 220 * t));
    expect(truePeak(low)).toBeCloseTo(0.5, 2);
  });

  it('band shares flag boomy bass and harsh treble in synthetic signals', async () => {
    const { bandShare } = await import('./audio-assertions.ts');
    const boomy = signal(
      1,
      (t) => 0.5 * Math.sin(2 * Math.PI * 40 * t) + 0.05 * Math.sin(2 * Math.PI * 500 * t),
    );
    const harsh = signal(
      1,
      (t) => 0.1 * Math.sin(2 * Math.PI * 300 * t) + 0.4 * Math.sin(2 * Math.PI * 7000 * t),
    );
    expect(bandShare(boomy, { toHz: 60 })).toBeGreaterThan(0.9);
    expect(bandShare(harsh, { fromHz: 4000 })).toBeGreaterThan(0.9);
  });
});

describe('loudness jumps (QA, handoff 7)', () => {
  it('catch a 6 dB step, and pass a 6 dB glide over ten seconds', async () => {
    const { assertNoLoudnessJump, largestLoudnessJump } = await import('./audio-assertions.ts');
    const tone = (t: number) => Math.sin(2 * Math.PI * 1000 * t);
    const step = signal(12, (t) => (t < 6 ? 0.1 : 0.2) * tone(t));
    expect(largestLoudnessJump(step).jumpLu).toBeGreaterThan(5);
    expect(() => assertNoLoudnessJump(step, 2)).toThrow(/Loudness jumps/);
    const glide = signal(12, (t) => 0.1 * 2 ** Math.min(1, t / 10) * tone(t));
    expect(assertNoLoudnessJump(glide, 1.5)).toBeLessThan(1);
  });
});

describe('listening bands (refinement, handoff 8)', () => {
  it('identify a harsh, presence-heavy signal and a sub-heavy one', async () => {
    const { bandProfile, LISTENING_BANDS } = await import('./audio-assertions.ts');
    const harsh = signal(
      1,
      (t) => 0.05 * Math.sin(2 * Math.PI * 400 * t) + 0.4 * Math.sin(2 * Math.PI * 3200 * t),
    );
    const boomy = signal(
      1,
      (t) => 0.5 * Math.sin(2 * Math.PI * 45 * t) + 0.05 * Math.sin(2 * Math.PI * 500 * t),
    );
    const h = bandProfile(harsh, LISTENING_BANDS);
    const b = bandProfile(boomy, LISTENING_BANDS);
    expect(h.presence).toBeGreaterThan(0.9);
    expect(h.sub).toBeLessThan(0.01);
    expect(b.sub).toBeGreaterThan(0.9);
    expect(b.presence).toBeLessThan(0.01);
  });

  it('measure a known 6 dB level difference as about 6 LU', async () => {
    const { integratedLoudness } = await import('./audio-assertions.ts');
    const tone = (amplitude: number) =>
      signal(4, (t) => amplitude * Math.sin(2 * Math.PI * 1000 * t));
    const difference = integratedLoudness(tone(0.2)) - integratedLoudness(tone(0.1));
    expect(difference).toBeCloseTo(6.02, 1);
  });
});
