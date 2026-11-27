import { describe, expect, it } from 'vitest';
import {
  assertMonoCompatible,
  assertNoClicks,
  assertNoPeriodicity,
  assertNoResonance,
  assertStereoMovement,
  MIN_AUDIBLE_PATTERN_DEPTH,
  monoLossDb,
  assertNoSilence,
  assertNumericallyClean,
  assertPeakBelow,
  assertRmsWithin,
  assertSpectralBalance,
  bandShare,
  levelOverTime,
  MAX_HIGH_BAND_SHARE,
  spectralCentroid,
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

describe('bandShare', () => {
  it('puts a 40 Hz tone below 60 Hz and a 220 Hz tone above it', () => {
    expect(bandShare(signal(2, sine(40, 0.1)), { toHz: 60 })).toBeGreaterThan(0.95);
    expect(bandShare(clean(), { toHz: 60 })).toBeLessThan(0.01);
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
