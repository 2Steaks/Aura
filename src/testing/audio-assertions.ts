/**
 * Shared audio assertions for judging rendered engine output (test-support code).
 *
 * Every assertion takes a rendered `AudioBuffer`, checks all channels, throws an `Error`
 * with a measured value and a timestamp when the audio is defective, and returns the
 * measurement when it is not. Windows are in seconds. Bounds are the engine's shared `Range`
 * with either side optional.
 */
import type { Range } from '../engine/index.ts';

/** A time range within a buffer, in seconds. `from` defaults to 0, `to` to the end. */
export interface TimeWindow {
  from?: number;
  to?: number;
}

function sampleRange(buffer: AudioBuffer, window: TimeWindow = {}): [number, number] {
  const from = Math.max(0, Math.round((window.from ?? 0) * buffer.sampleRate));
  const to = Math.min(
    buffer.length,
    Math.round((window.to ?? buffer.duration) * buffer.sampleRate),
  );
  return [from, to];
}

function channels(buffer: AudioBuffer): Float32Array[] {
  return Array.from({ length: buffer.numberOfChannels }, (_, ch) => buffer.getChannelData(ch));
}

const seconds = (buffer: AudioBuffer, index: number) => (index / buffer.sampleRate).toFixed(4);
const dbfs = (level: number) => `${(20 * Math.log10(level)).toFixed(1)} dBFS`;

/** Fail if any sample in the window reaches `ceiling` (linear, absolute). Returns the peak. */
export function assertPeakBelow(buffer: AudioBuffer, ceiling: number, window?: TimeWindow): number {
  const [from, to] = sampleRange(buffer, window);
  let peak = 0;
  let peakAt = from;
  for (const data of channels(buffer)) {
    for (let i = from; i < to; i++) {
      const level = Math.abs(data[i] ?? 0);
      if (level > peak) {
        peak = level;
        peakAt = i;
      }
    }
  }
  if (!(peak < ceiling)) {
    throw new Error(
      `Peak ${peak.toFixed(5)} (${dbfs(peak)}) at ${seconds(buffer, peakAt)}s reaches the ceiling ${ceiling} (${dbfs(ceiling)}).`,
    );
  }
  return peak;
}

/** Fail unless the RMS level (over all channels) in the window is within `range`. Returns the RMS. */
export function assertRmsWithin(
  buffer: AudioBuffer,
  range: Partial<Range>,
  window?: TimeWindow,
): number {
  const [from, to] = sampleRange(buffer, window);
  const data = channels(buffer);
  let sumOfSquares = 0;
  for (const channel of data) {
    for (let i = from; i < to; i++) sumOfSquares += (channel[i] ?? 0) ** 2;
  }
  const count = Math.max(1, (to - from) * data.length);
  const rms = Math.sqrt(sumOfSquares / count);
  const { min = 0, max = Infinity } = range;
  if (!(rms >= min && rms <= max)) {
    throw new Error(
      `RMS ${rms.toFixed(5)} (${dbfs(rms)}) over ${seconds(buffer, from)}s-${seconds(buffer, to)}s is outside [${min}, ${max}].`,
    );
  }
  return rms;
}

/** RMS and sample peak (over all channels) of one window of a buffer. */
export interface WindowLevel {
  /** Window start, seconds. */
  readonly from: number;
  /** Window end, seconds. */
  readonly to: number;
  readonly rms: number;
  readonly peak: number;
}

/**
 * Level over time: RMS and peak in consecutive windows of `windowSeconds` across `span`
 * (default: the whole buffer). A trailing window shorter than `windowSeconds` is dropped, so
 * every value covers the same length and the series compares like with like.
 */
export function levelOverTime(
  buffer: AudioBuffer,
  windowSeconds: number,
  span: TimeWindow = {},
): WindowLevel[] {
  const start = span.from ?? 0;
  const end = Math.min(span.to ?? buffer.duration, buffer.duration);
  const data = channels(buffer);
  const series: WindowLevel[] = [];
  for (let i = 0; start + (i + 1) * windowSeconds <= end + 1e-9; i++) {
    const window = { from: start + i * windowSeconds, to: start + (i + 1) * windowSeconds };
    const [from, to] = sampleRange(buffer, window);
    let sumOfSquares = 0;
    let peak = 0;
    for (const channel of data) {
      for (let n = from; n < to; n++) {
        const sample = channel[n] ?? 0;
        sumOfSquares += sample * sample;
        peak = Math.max(peak, Math.abs(sample));
      }
    }
    const rms = Math.sqrt(sumOfSquares / Math.max(1, (to - from) * data.length));
    series.push({ ...window, rms, peak });
  }
  return series;
}

/**
 * Smallest discontinuity counted as a click, as a jump in sample slope (second difference).
 * A step of 0.02 (about -34 dBFS) is audible as a tick on quiet ambient material, while a
 * smooth tone's slope changes far less: a 220 Hz sine at full scale changes by about 0.0008.
 */
export const CLICK_THRESHOLD = 0.02;

/**
 * How far a click must stand out from the surrounding slope changes (RMS of the second
 * difference nearby). Broadband noise has large slope changes everywhere but none isolated;
 * Gaussian-like material essentially never reaches 10x its own RMS.
 */
export const CLICK_LOCAL_RATIO = 10;

/** Context either side of a sample used to judge "stands out": 5 ms, short enough to stay local. */
export const CLICK_CONTEXT_SECONDS = 0.005;

/** Samples either side excluded from the context, so the click's own energy can't mask it. */
const CLICK_GUARD_SAMPLES = 2;

/**
 * Fail if any sample is a discontinuity: its second difference exceeds `threshold` AND is
 * `CLICK_LOCAL_RATIO` times the local RMS of the second difference. Returns the largest
 * second difference found.
 */
export function assertNoClicks(
  buffer: AudioBuffer,
  threshold = CLICK_THRESHOLD,
  window?: TimeWindow,
): number {
  const [from, to] = sampleRange(buffer, window);
  const context = Math.max(
    CLICK_GUARD_SAMPLES + 1,
    Math.round(CLICK_CONTEXT_SECONDS * buffer.sampleRate),
  );
  let largest = 0;
  for (const [ch, data] of channels(buffer).entries()) {
    const length = data.length;
    // Second difference centred on sample i: how sharply the waveform changes direction.
    const d2 = new Float64Array(length);
    for (let i = 1; i < length - 1; i++) {
      d2[i] = (data[i + 1] ?? 0) - 2 * (data[i] ?? 0) + (data[i - 1] ?? 0);
    }
    // Prefix sums of d2^2 so each local RMS is O(1).
    const energy = new Float64Array(length + 1);
    for (let i = 0; i < length; i++) energy[i + 1] = (energy[i] ?? 0) + (d2[i] ?? 0) ** 2;
    const sum = (a: number, b: number) => {
      const lo = Math.max(0, a);
      const hi = Math.min(length, b);
      return hi > lo ? (energy[hi] ?? 0) - (energy[lo] ?? 0) : 0;
    };

    for (let i = Math.max(1, from); i < Math.min(length - 1, to); i++) {
      const jump = Math.abs(d2[i] ?? 0);
      largest = Math.max(largest, jump);
      if (jump <= threshold) continue;
      const outer = sum(i - context, i + context + 1);
      const guard = sum(i - CLICK_GUARD_SAMPLES, i + CLICK_GUARD_SAMPLES + 1);
      const count =
        Math.min(length, i + context + 1) -
        Math.max(0, i - context) -
        (2 * CLICK_GUARD_SAMPLES + 1);
      const localRms = Math.sqrt(Math.max(0, outer - guard) / Math.max(1, count));
      if (jump > CLICK_LOCAL_RATIO * localRms) {
        throw new Error(
          `Click at ${seconds(buffer, i)}s on channel ${ch}: slope jump ${jump.toFixed(5)} exceeds ${threshold} and is ${(jump / Math.max(localRms, 1e-12)).toFixed(1)}x the local level.`,
        );
      }
    }
  }
  return largest;
}

/**
 * Magnitudes below this (but non-zero) are denormal in float32, the format Web Audio renders in.
 * Denormals are very slow on many CPUs and mean a decaying feedback path isn't flushed to zero.
 */
export const DENORMAL_THRESHOLD = 2 ** -126;

/** Fail on any NaN, infinite or denormal sample anywhere in the buffer. */
export function assertNumericallyClean(buffer: AudioBuffer): void {
  for (const [ch, data] of channels(buffer).entries()) {
    for (let i = 0; i < data.length; i++) {
      const value = data[i] ?? 0;
      const where = `at ${seconds(buffer, i)}s on channel ${ch}`;
      if (Number.isNaN(value)) throw new Error(`NaN sample ${where}.`);
      if (!Number.isFinite(value)) throw new Error(`Infinite sample (${value}) ${where}.`);
      if (value !== 0 && Math.abs(value) < DENORMAL_THRESHOLD) {
        throw new Error(`Denormal sample (${value}) ${where}.`);
      }
    }
  }
}

/** Level below which audio counts as silent: -60 dBFS, inaudible under normal listening. */
export const SILENCE_FLOOR = 1e-3;

/**
 * Longest stretch below `SILENCE_FLOOR` tolerated before it counts as a dropout. 50 ms is
 * clearly audible as a gap, yet far longer than any waveform spends near a zero crossing.
 */
export const SILENCE_MAX_GAP_SECONDS = 0.05;

export interface SilenceOptions {
  floor?: number;
  maxGapSeconds?: number;
}

/**
 * Fail if every channel stays below `floor` for longer than `maxGapSeconds` anywhere in the
 * window. Returns the longest such gap in seconds.
 */
export function assertNoSilence(
  buffer: AudioBuffer,
  window?: TimeWindow,
  { floor = SILENCE_FLOOR, maxGapSeconds = SILENCE_MAX_GAP_SECONDS }: SilenceOptions = {},
): number {
  const [from, to] = sampleRange(buffer, window);
  const data = channels(buffer);
  const maxGap = Math.round(maxGapSeconds * buffer.sampleRate);
  let longest = 0;
  let gapStart = from;
  for (let i = from; i < to; i++) {
    const audible = data.some((channel) => Math.abs(channel[i] ?? 0) >= floor);
    if (audible) {
      gapStart = i + 1;
      continue;
    }
    const gap = i + 1 - gapStart;
    longest = Math.max(longest, gap);
    if (gap > maxGap) {
      throw new Error(
        `Unintended silence from ${seconds(buffer, gapStart)}s: below ${floor} (${dbfs(floor)}) for more than ${maxGapSeconds}s.`,
      );
    }
  }
  return longest / buffer.sampleRate;
}

/** Low/mid edge: below 250 Hz is the body of drones and sub-bass; above it, pads and voice range. */
export const LOW_MID_EDGE_HZ = 250;

/** Mid/high edge: above 4 kHz is where hiss, sibilance and fatigue live on long listens. */
export const MID_HIGH_EDGE_HZ = 4000;

/**
 * Default ceiling on the high band's share of energy. Pink noise puts about 25% of its energy
 * above 4 kHz; a bed brighter than pink reads as hissy over hours of listening.
 */
export const MAX_HIGH_BAND_SHARE = 0.25;

/** Analysis frame: 4096 samples gives ~12 Hz resolution at 48 kHz, ample for three bands. */
const FFT_SIZE = 4096;

/** Share of total energy (0..1, summing to 1) in each band. */
export interface SpectralBalance {
  low: number;
  mid: number;
  high: number;
}

/** In-place iterative radix-2 FFT; `re.length` must be a power of two. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j] ?? 0, re[i] ?? 0];
      [im[i], im[j]] = [im[j] ?? 0, im[i] ?? 0];
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const angle = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < size / 2; k++) {
        const wr = Math.cos(angle * k);
        const wi = Math.sin(angle * k);
        const a = start + k;
        const b = a + size / 2;
        const br = (re[b] ?? 0) * wr - (im[b] ?? 0) * wi;
        const bi = (re[b] ?? 0) * wi + (im[b] ?? 0) * wr;
        re[b] = (re[a] ?? 0) - br;
        im[b] = (im[a] ?? 0) - bi;
        re[a] = (re[a] ?? 0) + br;
        im[a] = (im[a] ?? 0) + bi;
      }
    }
  }
}

/**
 * Average power per FFT bin (index k is k * sampleRate / FFT_SIZE Hz) of the channel-averaged
 * signal, from Hann-windowed, half-overlapping frames. Bin 0 (DC) is zeroed: an offset is not
 * part of any audible band.
 */
function powerSpectrum(buffer: AudioBuffer, window?: TimeWindow): Float64Array {
  const [from, to] = sampleRange(buffer, window);
  const data = channels(buffer);
  const hann = Float64Array.from(
    { length: FFT_SIZE },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_SIZE),
  );
  const power = new Float64Array(FFT_SIZE / 2 + 1);
  for (let start = from; start < to; start += FFT_SIZE / 2) {
    const re = new Float64Array(FFT_SIZE);
    const im = new Float64Array(FFT_SIZE);
    for (let i = 0; i < FFT_SIZE && start + i < to; i++) {
      let mono = 0;
      for (const channel of data) mono += channel[start + i] ?? 0;
      re[i] = (mono / data.length) * (hann[i] ?? 0);
    }
    fft(re, im);
    for (let k = 1; k <= FFT_SIZE / 2; k++) {
      power[k] = (power[k] ?? 0) + (re[k] ?? 0) ** 2 + (im[k] ?? 0) ** 2;
    }
  }
  return power;
}

/** A frequency band; `fromHz` defaults to 0 and `toHz` to Nyquist. */
export interface Band {
  fromHz?: number;
  toHz?: number;
}

/** Share of `power`'s total in [fromHz, toHz); 0 if there is no energy at all. */
function shareOf(
  power: Float64Array,
  binHz: number,
  { fromHz = 0, toHz = Infinity }: Band,
): number {
  let inBand = 0;
  let total = 0;
  for (const [k, p] of power.entries()) {
    total += p;
    if (k * binHz >= fromHz && k * binHz < toHz) inBand += p;
  }
  return total === 0 ? 0 : inBand / total;
}

/** Share of total energy (0..1) in `band` ([fromHz, toHz)) of the channel-averaged signal. */
export function bandShare(buffer: AudioBuffer, band: Band, window?: TimeWindow): number {
  return shareOf(powerSpectrum(buffer, window), buffer.sampleRate / FFT_SIZE, band);
}

/**
 * Power-weighted mean frequency in Hz: where the sound's "brightness" sits. A slowly drifting
 * filter shows up as a drifting centroid. Returns 0 for silence.
 */
export function spectralCentroid(buffer: AudioBuffer, window?: TimeWindow): number {
  const power = powerSpectrum(buffer, window);
  const binHz = buffer.sampleRate / FFT_SIZE;
  let weighted = 0;
  let total = 0;
  for (const [k, p] of power.entries()) {
    weighted += p * k * binHz;
    total += p;
  }
  return total === 0 ? 0 : weighted / total;
}

/** Coarse low/mid/high energy split of the channel-averaged signal, from Hann-windowed frames. */
export function spectralBalance(buffer: AudioBuffer, window?: TimeWindow): SpectralBalance {
  const power = powerSpectrum(buffer, window);
  const binHz = buffer.sampleRate / FFT_SIZE;
  const low = shareOf(power, binHz, { toHz: LOW_MID_EDGE_HZ });
  const mid = shareOf(power, binHz, { fromHz: LOW_MID_EDGE_HZ, toHz: MID_HIGH_EDGE_HZ });
  const high = shareOf(power, binHz, { fromHz: MID_HIGH_EDGE_HZ });
  return { low, mid, high };
}

/** Fail unless each band's energy share is within its range. Returns the measured balance. */
export function assertSpectralBalance(
  buffer: AudioBuffer,
  limits: Partial<Record<keyof SpectralBalance, Partial<Range>>>,
  window?: TimeWindow,
): SpectralBalance {
  const balance = spectralBalance(buffer, window);
  const bands: (keyof SpectralBalance)[] = ['low', 'mid', 'high'];
  for (const band of bands) {
    const { min = 0, max = 1 } = limits[band] ?? {};
    const share = balance[band];
    if (!(share >= min && share <= max)) {
      const summary = bands.map((b) => `${b} ${(balance[b] * 100).toFixed(1)}%`).join(', ');
      throw new Error(
        `Spectral balance: ${band} band share ${(share * 100).toFixed(1)}% is outside [${min * 100}%, ${max * 100}%] (${summary}).`,
      );
    }
  }
  return balance;
}

/**
 * Largest energy a mono fold-down may lose relative to the stereo signal, in dB. Identical
 * channels lose 0 dB; fully uncorrelated (independent) channels lose 3 dB; anything beyond
 * means parts of the image cancel (anti-phase content), which vanishes on a phone speaker.
 */
export const MAX_MONO_LOSS_DB = 3;

/**
 * Energy lost when the window is folded to mono, in dB (positive = quieter): the mean power
 * of (L + R) / 2 against the mean power of L and R. Needs a stereo buffer.
 */
export function monoLossDb(buffer: AudioBuffer, window?: TimeWindow): number {
  const [from, to] = sampleRange(buffer, window);
  const [left, right] = channels(buffer);
  if (!left || !right) return 0;
  let mono = 0;
  let stereo = 0;
  for (let i = from; i < to; i++) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    mono += ((l + r) / 2) ** 2;
    stereo += (l * l + r * r) / 2;
  }
  return stereo === 0 ? 0 : -10 * Math.log10(Math.max(mono, Number.MIN_VALUE) / stereo);
}

/** Fail if folding to mono loses more than `maxLossDb`. Returns the loss in dB. */
export function assertMonoCompatible(
  buffer: AudioBuffer,
  maxLossDb = MAX_MONO_LOSS_DB,
  window?: TimeWindow,
): number {
  const loss = monoLossDb(buffer, window);
  if (!(loss <= maxLossDb)) {
    throw new Error(
      `Mono fold-down loses ${loss.toFixed(2)} dB, more than ${maxLossDb} dB: part of the image cancels in mono.`,
    );
  }
  return loss;
}

/** Stereo image of one window. */
export interface WindowStereo {
  readonly from: number;
  readonly to: number;
  /** Left level over right level, dB: positive leans left. */
  readonly balanceDb: number;
}

/** Stereo balance in consecutive windows of `windowSeconds` across `span`. */
export function stereoOverTime(
  buffer: AudioBuffer,
  windowSeconds: number,
  span: TimeWindow = {},
): WindowStereo[] {
  const [left, right] = channels(buffer);
  if (!left || !right) return [];
  const start = span.from ?? 0;
  const end = Math.min(span.to ?? buffer.duration, buffer.duration);
  const series: WindowStereo[] = [];
  for (let i = 0; start + (i + 1) * windowSeconds <= end + 1e-9; i++) {
    const window = { from: start + i * windowSeconds, to: start + (i + 1) * windowSeconds };
    const [from, to] = sampleRange(buffer, window);
    let l = 0;
    let r = 0;
    for (let n = from; n < to; n++) {
      l += (left[n] ?? 0) ** 2;
      r += (right[n] ?? 0) ** 2;
    }
    const balanceDb = l === 0 || r === 0 ? 0 : 10 * Math.log10(l / r);
    series.push({ ...window, balanceDb });
  }
  return series;
}

/**
 * Fail unless the stereo balance moves by at least `minSpreadDb` (largest minus smallest
 * balance over windows of `windowSeconds`): the image is alive, not frozen. Returns the spread.
 */
export function assertStereoMovement(
  buffer: AudioBuffer,
  minSpreadDb: number,
  windowSeconds: number,
  span?: TimeWindow,
): number {
  const balances = stereoOverTime(buffer, windowSeconds, span).map(({ balanceDb }) => balanceDb);
  const spread = balances.length > 0 ? Math.max(...balances) - Math.min(...balances) : 0;
  if (!(spread >= minSpreadDb)) {
    throw new Error(
      `Stereo balance moves by only ${spread.toFixed(2)} dB over ${balances.length} windows of ${windowSeconds}s (at least ${minSpreadDb} dB expected).`,
    );
  }
  return spread;
}

/** Level envelope frame for periodicity analysis: long enough to average out waveform cycles. */
const PERIODICITY_FRAME_SECONDS = 0.05;
/** Slow level drift (longer than this) is removed before looking for a repeating pattern. */
const PERIODICITY_DETREND_SECONDS = 1;

/**
 * Normalised autocorrelation above which a repeating level pattern counts as rhythmic. 1 is a
 * perfect repeat, 0 none; irregular material sits well under 0.3.
 */
export const MAX_PERIODICITY = 0.5;

/**
 * Patterns shallower than this (RMS of the level ripple relative to the mean level, ~0.4 dB)
 * are inaudible however regular they are; a sustained chord always has some ripple from its
 * own waveform, which is not a rhythm.
 */
export const MIN_AUDIBLE_PATTERN_DEPTH = 0.05;

export interface Periodicity {
  /** Strongest normalised autocorrelation of the level pattern within the lag range. */
  readonly correlation: number;
  /** Lag at which it occurs, seconds. */
  readonly lagSeconds: number;
  /** Depth of the level pattern: ripple RMS over mean level. */
  readonly depth: number;
}

/**
 * How strongly the level envelope repeats itself at some lag in `lags` (seconds): the
 * signature of a rhythmic echo or a loop. The envelope is RMS per 50 ms frame, with drift
 * slower than a second removed.
 */
export function periodicity(buffer: AudioBuffer, lags: Range, window?: TimeWindow): Periodicity {
  const span = { from: window?.from ?? 0, to: window?.to ?? buffer.duration };
  const envelope = levelOverTime(buffer, PERIODICITY_FRAME_SECONDS, span).map(({ rms }) => rms);
  const mean = envelope.reduce((sum, value) => sum + value, 0) / Math.max(1, envelope.length);
  const half = Math.round(PERIODICITY_DETREND_SECONDS / PERIODICITY_FRAME_SECONDS / 2);
  const ripple = envelope.map((value, i) => {
    const near = envelope.slice(Math.max(0, i - half), i + half + 1);
    return value - near.reduce((sum, each) => sum + each, 0) / near.length;
  });
  const depth =
    mean === 0
      ? 0
      : Math.sqrt(ripple.reduce((sum, value) => sum + value * value, 0) / ripple.length) / mean;
  let best = { correlation: 0, lagSeconds: 0 };
  const minLag = Math.max(1, Math.round(lags.min / PERIODICITY_FRAME_SECONDS));
  const maxLag = Math.min(ripple.length - 2, Math.round(lags.max / PERIODICITY_FRAME_SECONDS));
  for (let lag = minLag; lag <= maxLag; lag++) {
    let cross = 0;
    let a = 0;
    let b = 0;
    for (let i = 0; i + lag < ripple.length; i++) {
      const x = ripple[i] ?? 0;
      const y = ripple[i + lag] ?? 0;
      cross += x * y;
      a += x * x;
      b += y * y;
    }
    const correlation = a > 0 && b > 0 ? cross / Math.sqrt(a * b) : 0;
    if (correlation > best.correlation) {
      best = { correlation, lagSeconds: lag * PERIODICITY_FRAME_SECONDS };
    }
  }
  return { ...best, depth };
}

/**
 * Fail if the level envelope repeats at a lag in `lags` with correlation above
 * `maxCorrelation` and a depth that could be heard. Returns the measurement.
 */
export function assertNoPeriodicity(
  buffer: AudioBuffer,
  lags: Range,
  maxCorrelation = MAX_PERIODICITY,
  window?: TimeWindow,
): Periodicity {
  const result = periodicity(buffer, lags, window);
  if (result.correlation > maxCorrelation && result.depth >= MIN_AUDIBLE_PATTERN_DEPTH) {
    throw new Error(
      `Level pattern repeats every ${result.lagSeconds.toFixed(2)}s (correlation ${result.correlation.toFixed(2)}, depth ${(result.depth * 100).toFixed(1)}%): a rhythmic pattern.`,
    );
  }
  return result;
}

/**
 * Prominence (dB above the local spectral median) at which a narrow peak in noise-like
 * material counts as a resonance: a whistling filter, not colour. Broad colouring (a Q ≤ 1
 * band-pass) stays far under it; a filter ringing at Q 10 or more stands well above.
 * Only meaningful for noise-like material: a tonal Layer's partials are narrow peaks by design.
 */
export const MAX_RESONANCE_PROMINENCE_DB = 10;

/** Half-width of the local reference around each bin, in octaves. */
const RESONANCE_REFERENCE_OCTAVES = 1 / 3;

export interface ResonancePeak {
  readonly frequencyHz: number;
  /** dB above the median of the surrounding third-octave either side. */
  readonly prominenceDb: number;
}

/** The most prominent narrow spectral peak in `band` (default 100 Hz–10 kHz). */
export function resonancePeak(
  buffer: AudioBuffer,
  window?: TimeWindow,
  { fromHz = 100, toHz = 10_000 }: Band = {},
): ResonancePeak {
  const power = powerSpectrum(buffer, window);
  const binHz = buffer.sampleRate / FFT_SIZE;
  const factor = 2 ** RESONANCE_REFERENCE_OCTAVES;
  let best: ResonancePeak = { frequencyHz: 0, prominenceDb: -Infinity };
  const first = Math.max(1, Math.ceil(fromHz / binHz));
  const last = Math.min(power.length - 1, Math.floor(toHz / binHz));
  for (let k = first; k <= last; k++) {
    const low = Math.max(1, Math.floor(k / factor));
    const high = Math.min(power.length - 1, Math.ceil(k * factor));
    const neighbours: number[] = [];
    // Exclude the peak's own few bins (a Hann window spreads a tone over ±2 bins).
    for (let j = low; j <= high; j++) if (Math.abs(j - k) > 2) neighbours.push(power[j] ?? 0);
    if (neighbours.length === 0) continue;
    neighbours.sort((a, b) => a - b);
    const median = neighbours[Math.floor(neighbours.length / 2)] ?? 0;
    const value = power[k] ?? 0;
    if (median <= 0 || value <= 0) continue;
    const prominenceDb = 10 * Math.log10(value / median);
    if (prominenceDb > best.prominenceDb) best = { frequencyHz: k * binHz, prominenceDb };
  }
  return best;
}

/** Fail if noise-like material has a resonant peak more prominent than `maxDb`. */
export function assertNoResonance(
  buffer: AudioBuffer,
  maxDb = MAX_RESONANCE_PROMINENCE_DB,
  window?: TimeWindow,
): ResonancePeak {
  const peak = resonancePeak(buffer, window);
  if (!(peak.prominenceDb <= maxDb)) {
    throw new Error(
      `Resonant peak at ${peak.frequencyHz.toFixed(0)} Hz stands ${peak.prominenceDb.toFixed(1)} dB above its surroundings (limit ${maxDb} dB).`,
    );
  }
  return peak;
}
