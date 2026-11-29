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
/**
 * Analysis frame for named band shares: 16384 samples, ~2.9 Hz bins at 48 kHz. At 12 Hz a
 * 65 Hz fundamental lands largely in the 58.6 Hz bin and reads as sub-bass below a 60 Hz edge
 * (Sleep measured "18% sub" that way with under 1% below 50 Hz).
 */
const BAND_FFT_SIZE = 16384;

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
function powerSpectrum(buffer: AudioBuffer, window?: TimeWindow, size = FFT_SIZE): Float64Array {
  const [from, to] = sampleRange(buffer, window);
  const data = channels(buffer);
  const hann = Float64Array.from(
    { length: size },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size),
  );
  const power = new Float64Array(size / 2 + 1);
  for (let start = from; start < to; start += size / 2) {
    const re = new Float64Array(size);
    const im = new Float64Array(size);
    for (let i = 0; i < size && start + i < to; i++) {
      let mono = 0;
      for (const channel of data) mono += channel[start + i] ?? 0;
      re[i] = (mono / data.length) * (hann[i] ?? 0);
    }
    fft(re, im);
    for (let k = 1; k <= size / 2; k++) {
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

/** Spectral peaks considered by `roughness`: the strongest this many. */
const ROUGHNESS_PEAKS = 24;
/** Peaks weaker than this, relative to the strongest, are ignored (dB). */
const ROUGHNESS_FLOOR_DB = -40;

/**
 * Sensory roughness of the channel-averaged signal (Sethares' model of Plomp and Levelt's
 * dissonance curve), from its strongest spectral peaks: every pair of peaks adds the product
 * of their amplitudes, weighted by how far their gap sits in the rough zone (strongest at about
 * a quarter of a critical band, nothing for unisons or wide intervals). Normalised by the
 * peaks' total energy, so it describes the interval content, not the level: a fifth reads
 * low, a minor second high. For comparing states of the same material (a transition against
 * the Modes either side), not as an absolute scale.
 */
export function roughness(buffer: AudioBuffer, window?: TimeWindow): number {
  const power = powerSpectrum(buffer, window, BAND_FFT_SIZE);
  const binHz = buffer.sampleRate / BAND_FFT_SIZE;
  const peaks: { hz: number; amplitude: number }[] = [];
  for (let k = 2; k < power.length - 1; k++) {
    const p = power[k] ?? 0;
    if (p > (power[k - 1] ?? 0) && p >= (power[k + 1] ?? 0)) {
      peaks.push({ hz: k * binHz, amplitude: Math.sqrt(p) });
    }
  }
  peaks.sort((a, b) => b.amplitude - a.amplitude);
  const strongest = peaks[0]?.amplitude ?? 0;
  const floor = strongest * 10 ** (ROUGHNESS_FLOOR_DB / 20);
  const kept = peaks.slice(0, ROUGHNESS_PEAKS).filter(({ amplitude }) => amplitude >= floor);
  let rough = 0;
  let energy = 0;
  for (const [i, a] of kept.entries()) {
    energy += a.amplitude ** 2;
    for (const b of kept.slice(i + 1)) {
      const low = Math.min(a.hz, b.hz);
      const scale = 0.24 / (0.0207 * low + 18.96);
      const gap = Math.abs(a.hz - b.hz);
      rough +=
        a.amplitude * b.amplitude * (Math.exp(-3.5 * scale * gap) - Math.exp(-5.75 * scale * gap));
    }
  }
  return energy === 0 ? 0 : rough / energy;
}

/** Share of total energy (0..1) in `band` ([fromHz, toHz)) of the channel-averaged signal. */
export function bandShare(buffer: AudioBuffer, band: Band, window?: TimeWindow): number {
  return shareOf(
    powerSpectrum(buffer, window, BAND_FFT_SIZE),
    buffer.sampleRate / BAND_FFT_SIZE,
    band,
  );
}

/** Power-weighted mean frequency (Hz) of a power spectrum; 0 when it has no energy. */
function centroidOf(power: Float64Array, binHz: number): number {
  let weighted = 0;
  let total = 0;
  for (const [k, p] of power.entries()) {
    weighted += p * k * binHz;
    total += p;
  }
  return total === 0 ? 0 : weighted / total;
}

/**
 * Power-weighted mean frequency in Hz: where the sound's "brightness" sits. A slowly drifting
 * filter shows up as a drifting centroid. Returns 0 for silence.
 */
export function spectralCentroid(buffer: AudioBuffer, window?: TimeWindow): number {
  return centroidOf(powerSpectrum(buffer, window), buffer.sampleRate / FFT_SIZE);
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

// ---------------------------------------------------------------------------
// Sound-design measurements (handoff 3)
//
// These judge the four Modes at the facade seam: band profiles against a design target,
// brightness and tilt over time, loudness, stereo image, how much the sound changes per
// window, and whether it repeats. Like the assertions above, each measurement returns what it
// measured and the `assert*` wrappers throw with the measured value when the output is
// outside the requested bounds.
// ---------------------------------------------------------------------------

/** Linear RMS of the channel-averaged signal in a window. */
function rmsOf(buffer: AudioBuffer, window: TimeWindow = {}): number {
  const [from, to] = sampleRange(buffer, window);
  const data = channels(buffer);
  let sumOfSquares = 0;
  for (const channel of data) {
    for (let i = from; i < to; i++) sumOfSquares += (channel[i] ?? 0) ** 2;
  }
  return Math.sqrt(sumOfSquares / Math.max(1, (to - from) * data.length));
}

/** A named frequency band for a profile. Names must be unique within one profile. */
export interface NamedBand extends Band {
  readonly name: string;
}

/** Measured share of total energy (0..1) for each named band. */
export type BandProfile = Readonly<Record<string, number>>;

/**
 * Share of total energy in each named band, from one averaged spectrum. Bands may overlap;
 * their shares therefore need not sum to 1. Useful for a mode's frequency profile (sub, low,
 * low-mid, mid, high) without recomputing the spectrum for every band.
 */
export function bandProfile(
  buffer: AudioBuffer,
  bands: readonly NamedBand[],
  window?: TimeWindow,
): BandProfile {
  const power = powerSpectrum(buffer, window, BAND_FFT_SIZE);
  const binHz = buffer.sampleRate / BAND_FFT_SIZE;
  const profile: Record<string, number> = {};
  for (const band of bands) profile[band.name] = shareOf(power, binHz, band);
  return profile;
}

/** A named band with the range its share must fall inside (0..1; defaults 0 and 1). */
export interface BandTarget extends NamedBand {
  readonly share: Partial<Range>;
}

/**
 * Fail unless each named band's share sits inside its target range. Returns the measured
 * profile. The ranges are design bounds, deliberately looser than the mode sheets' targets so
 * a mode can leave its character without failing on taste.
 */
export function assertBandProfileWithin(
  buffer: AudioBuffer,
  targets: readonly BandTarget[],
  window?: TimeWindow,
): BandProfile {
  const profile = bandProfile(buffer, targets, window);
  for (const target of targets) {
    const value = profile[target.name] ?? 0;
    const { min = 0, max = 1 } = target.share;
    if (!(value >= min && value <= max)) {
      const summary = targets
        .map((band) => `${band.name} ${((profile[band.name] ?? 0) * 100).toFixed(1)}%`)
        .join(', ');
      throw new Error(
        `Band ${target.name} share ${(value * 100).toFixed(1)}% is outside [${(min * 100).toFixed(1)}%, ${(max * 100).toFixed(1)}%] (${summary}).`,
      );
    }
  }
  return profile;
}

/** One window's spectral centroid, in Hz. */
export interface CentroidWindow {
  readonly from: number;
  readonly to: number;
  readonly centroidHz: number;
}

/**
 * Spectral centroid in consecutive windows of `windowSeconds` across `span`. A trailing partial
 * window is dropped, matching `levelOverTime`, so the two series align index for index.
 */
export function spectralCentroidOverTime(
  buffer: AudioBuffer,
  windowSeconds: number,
  span: TimeWindow = {},
): CentroidWindow[] {
  const start = span.from ?? 0;
  const end = Math.min(span.to ?? buffer.duration, buffer.duration);
  const series: CentroidWindow[] = [];
  for (let i = 0; start + (i + 1) * windowSeconds <= end + 1e-9; i++) {
    const window = { from: start + i * windowSeconds, to: start + (i + 1) * windowSeconds };
    series.push({ ...window, centroidHz: spectralCentroid(buffer, window) });
  }
  return series;
}

export interface TiltOptions {
  /** Low edge of the regression band, Hz. */
  readonly fromHz?: number;
  /** High edge of the regression band, Hz. */
  readonly toHz?: number;
  /** Resolution of the fractional-octave bands used before the regression. */
  readonly bandsPerOctave?: number;
}

/**
 * Spectral tilt in dB per octave over `fromHz`–`toHz`: the slope of third-octave band power
 * against log frequency. White noise is about 0, pink about −3, brown about −6; a low-passed
 * sound is steeper and a brightened sound flatter or positive. Returns 0 for silence or when
 * there are too few bands to fit.
 */
export function spectralTilt(
  buffer: AudioBuffer,
  window?: TimeWindow,
  { fromHz = 100, toHz = 10_000, bandsPerOctave = 3 }: TiltOptions = {},
): number {
  const power = powerSpectrum(buffer, window);
  const binHz = buffer.sampleRate / FFT_SIZE;
  const factor = 2 ** (1 / bandsPerOctave);
  const points: { x: number; y: number }[] = [];
  for (let low = fromHz; low < toHz; low *= factor) {
    const high = Math.min(low * factor, toHz);
    const firstBin = Math.max(1, Math.ceil(low / binHz));
    const lastBin = Math.min(power.length, Math.ceil(high / binHz));
    let sum = 0;
    for (let k = firstBin; k < lastBin; k++) sum += power[k] ?? 0;
    const bins = lastBin - firstBin;
    if (bins <= 0 || sum <= 0) continue;
    // Power *density*: a flat spectrum must read flat, not +3 dB/octave from wider high bands.
    points.push({
      x: Math.log2(Math.sqrt(low * high)),
      y: 10 * Math.log10(sum / bins),
    });
  }
  if (points.length < 3) return 0;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  let covariance = 0;
  let variance = 0;
  for (const point of points) {
    covariance += (point.x - meanX) * (point.y - meanY);
    variance += (point.x - meanX) ** 2;
  }
  return variance === 0 ? 0 : covariance / variance;
}

/** One window's spectral tilt, in dB per octave. */
export interface TiltWindow {
  readonly from: number;
  readonly to: number;
  readonly tiltDbPerOctave: number;
}

/** Spectral tilt in consecutive windows of `windowSeconds` across `span`. */
export function spectralTiltOverTime(
  buffer: AudioBuffer,
  windowSeconds: number,
  span: TimeWindow = {},
  options?: TiltOptions,
): TiltWindow[] {
  const start = span.from ?? 0;
  const end = Math.min(span.to ?? buffer.duration, buffer.duration);
  const series: TiltWindow[] = [];
  for (let i = 0; start + (i + 1) * windowSeconds <= end + 1e-9; i++) {
    const window = { from: start + i * windowSeconds, to: start + (i + 1) * windowSeconds };
    series.push({ ...window, tiltDbPerOctave: spectralTilt(buffer, window, options) });
  }
  return series;
}

// --- Loudness (BS.1770-style K-weighting) -----------------------------------

/** BS.1770 absolute gate: blocks quieter than this are excluded from integrated loudness. */
export const LOUDNESS_ABSOLUTE_GATE_LUFS = -70;

/** BS.1770 relative gate, in LU below the absolute-gated loudness. */
export const LOUDNESS_RELATIVE_GATE_LU = -10;

/** K-weighting's high-shelf stage. */
const K_SHELF_HZ = 1681.974450955533;
const K_SHELF_GAIN_DB = 3.999843853973347;
const K_SHELF_Q = 0.7071752369554196;

/** K-weighting's high-pass stage. */
const K_HIGHPASS_HZ = 38.13547087602444;
const K_HIGHPASS_Q = 0.5003270373238773;

interface BiquadCoefficients {
  readonly b0: number;
  readonly b1: number;
  readonly b2: number;
  readonly a1: number;
  readonly a2: number;
}

interface BiquadState {
  z1: number;
  z2: number;
}

/** K-weighting's high-shelf coefficients, recomputed for the buffer's sample rate. */
function kShelf(sampleRate: number): BiquadCoefficients {
  const k = Math.tan((Math.PI * K_SHELF_HZ) / sampleRate);
  const vh = 10 ** (K_SHELF_GAIN_DB / 20);
  const vb = vh ** 0.4996667741545416;
  const a0 = 1 + k / K_SHELF_Q + k * k;
  return {
    b0: (vh + (vb * k) / K_SHELF_Q + k * k) / a0,
    b1: (2 * (k * k - vh)) / a0,
    b2: (vh - (vb * k) / K_SHELF_Q + k * k) / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / K_SHELF_Q + k * k) / a0,
  };
}

/** K-weighting's high-pass coefficients, recomputed for the buffer's sample rate. */
function kHighPass(sampleRate: number): BiquadCoefficients {
  const k = Math.tan((Math.PI * K_HIGHPASS_HZ) / sampleRate);
  const a0 = 1 + k / K_HIGHPASS_Q + k * k;
  return {
    b0: 1 / a0,
    b1: -2 / a0,
    b2: 1 / a0,
    a1: (2 * (k * k - 1)) / a0,
    a2: (1 - k / K_HIGHPASS_Q + k * k) / a0,
  };
}

/** One sample through a biquad (direct form I), advancing `state`. */
function biquad(input: number, coefficients: BiquadCoefficients, state: BiquadState): number {
  const output = coefficients.b0 * input + state.z1;
  state.z1 = coefficients.b1 * input - coefficients.a1 * output + state.z2;
  state.z2 = coefficients.b2 * input - coefficients.a2 * output;
  return output;
}

/** Mean square of the K-weighted signal per frame (channel-summed, as BS.1770 does). */
function loudnessFrames(
  buffer: AudioBuffer,
  frameSeconds: number,
  window?: TimeWindow,
): { readonly means: number[]; readonly frameSeconds: number; readonly fromSeconds: number } {
  const [from, to] = sampleRange(buffer, window);
  const samplesPerFrame = Math.max(1, Math.round(frameSeconds * buffer.sampleRate));
  const data = channels(buffer);
  const shelf = kShelf(buffer.sampleRate);
  const highPass = kHighPass(buffer.sampleRate);
  const states = data.map(() => ({ shelf: { z1: 0, z2: 0 }, highPass: { z1: 0, z2: 0 } }));
  const means: number[] = [];
  for (let start = from; start + samplesPerFrame <= to; start += samplesPerFrame) {
    let energy = 0;
    for (const [channelIndex, channel] of data.entries()) {
      const state = states[channelIndex];
      if (!state) continue;
      for (let i = start; i < start + samplesPerFrame; i++) {
        const weighted = biquad(
          biquad(channel[i] ?? 0, shelf, state.shelf),
          highPass,
          state.highPass,
        );
        energy += weighted * weighted;
      }
    }
    means.push(energy / samplesPerFrame);
  }
  return {
    means,
    frameSeconds: samplesPerFrame / buffer.sampleRate,
    fromSeconds: from / buffer.sampleRate,
  };
}

/** Loudness in LUFS for a channel-summed mean square (BS.1770's offset included). */
function loudnessOf(meanSquare: number): number {
  return meanSquare > 0 ? -0.691 + 10 * Math.log10(meanSquare) : -Infinity;
}

/** One short-term loudness window, in LUFS (−Infinity for silence). */
export interface LoudnessWindow {
  readonly from: number;
  readonly to: number;
  readonly lufs: number;
}

/**
 * Short-term loudness (K-weighted, channel-summed) in consecutive windows, in LUFS. The
 * default 3 s is EBU R128's short-term window. A trailing partial window is dropped.
 */
export function shortTermLoudness(
  buffer: AudioBuffer,
  windowSeconds = 3,
  span?: TimeWindow,
): LoudnessWindow[] {
  const frames = loudnessFrames(buffer, 0.1, span);
  const framesPerWindow = Math.max(1, Math.round(windowSeconds / frames.frameSeconds));
  const series: LoudnessWindow[] = [];
  for (let i = 0; i + framesPerWindow <= frames.means.length; i += framesPerWindow) {
    let sum = 0;
    for (let j = i; j < i + framesPerWindow; j++) sum += frames.means[j] ?? 0;
    series.push({
      from: frames.fromSeconds + i * frames.frameSeconds,
      to: frames.fromSeconds + (i + framesPerWindow) * frames.frameSeconds,
      lufs: loudnessOf(sum / framesPerWindow),
    });
  }
  return series;
}

/**
 * Integrated loudness in LUFS, BS.1770-style: 400 ms blocks with 75% overlap, an absolute
 * gate at −70 LUFS and a relative gate 10 LU below the absolute-gated loudness. Silence returns
 * −Infinity. This is the measure modes are matched on; tests allow a tolerance because the
 * target is refined by ear.
 */
export function integratedLoudness(buffer: AudioBuffer, window?: TimeWindow): number {
  const frames = loudnessFrames(buffer, 0.1, window);
  const framesPerBlock = Math.max(1, Math.round(0.4 / frames.frameSeconds));
  const blocks: number[] = [];
  for (let i = 0; i + framesPerBlock <= frames.means.length; i++) {
    let sum = 0;
    for (let j = i; j < i + framesPerBlock; j++) sum += frames.means[j] ?? 0;
    blocks.push(sum / framesPerBlock);
  }
  // Very short renders have no complete 400 ms block; treat each frame as a block then.
  if (blocks.length === 0) blocks.push(...frames.means);
  const absolute = blocks.filter(
    (meanSquare) => loudnessOf(meanSquare) > LOUDNESS_ABSOLUTE_GATE_LUFS,
  );
  if (absolute.length === 0) return -Infinity;
  const absoluteMean = absolute.reduce((sum, meanSquare) => sum + meanSquare, 0) / absolute.length;
  const relativeGate = loudnessOf(absoluteMean) + LOUDNESS_RELATIVE_GATE_LU;
  const gated = absolute.filter((meanSquare) => loudnessOf(meanSquare) > relativeGate);
  const mean =
    (gated.length > 0 ? gated : absolute).reduce((sum, value) => sum + value, 0) /
    (gated.length > 0 ? gated.length : absolute.length);
  return loudnessOf(mean);
}

/** Fail unless integrated loudness sits inside `range` (LUFS). Returns the measurement. */
export function assertIntegratedLoudnessWithin(
  buffer: AudioBuffer,
  range: Partial<Range>,
  window?: TimeWindow,
): number {
  const loudness = integratedLoudness(buffer, window);
  const { min = -Infinity, max = Infinity } = range;
  if (!(loudness >= min && loudness <= max)) {
    throw new Error(
      `Integrated loudness ${Number.isFinite(loudness) ? `${loudness.toFixed(1)} LUFS` : 'is silence'} is outside [${min}, ${max}] LUFS.`,
    );
  }
  return loudness;
}

// --- Stereo image -----------------------------------------------------------

/** A stereo image measurement. `widthDb` is side power over mid power. */
export interface StereoImage {
  /** Side-over-mid energy in dB: −Infinity for a mono/identical image, +Infinity in anti-phase. */
  readonly widthDb: number;
  /** Mid/side correlation, −1..1: 1 identical, 0 independent, −1 anti-phase. */
  readonly correlation: number;
}

/**
 * Stereo width and correlation in a window. Width is side-to-mid energy (0 dB means the side
 * carries as much energy as the mid, typical of independent channels); correlation detects
 * phase cancellation. A mono buffer reports −Infinity width and correlation 1.
 */
export function stereoImage(buffer: AudioBuffer, window?: TimeWindow): StereoImage {
  const [from, to] = sampleRange(buffer, window);
  const [left, right] = channels(buffer);
  if (!left || !right) return { widthDb: -Infinity, correlation: 1 };
  let midPower = 0;
  let sidePower = 0;
  let leftPower = 0;
  let rightPower = 0;
  let cross = 0;
  for (let i = from; i < to; i++) {
    const l = left[i] ?? 0;
    const r = right[i] ?? 0;
    midPower += ((l + r) / 2) ** 2;
    sidePower += ((l - r) / 2) ** 2;
    leftPower += l * l;
    rightPower += r * r;
    cross += l * r;
  }
  const widthDb =
    sidePower === 0 ? -Infinity : midPower === 0 ? Infinity : 10 * Math.log10(sidePower / midPower);
  const correlation =
    leftPower > 0 && rightPower > 0 ? cross / Math.sqrt(leftPower * rightPower) : 1;
  return { widthDb, correlation };
}

/** Fail unless the stereo width sits inside `range` (dB). Returns the measurement. */
export function assertStereoWidthWithin(
  buffer: AudioBuffer,
  range: Partial<Range>,
  window?: TimeWindow,
): StereoImage {
  const image = stereoImage(buffer, window);
  const { min = -Infinity, max = Infinity } = range;
  if (!(image.widthDb >= min && image.widthDb <= max)) {
    throw new Error(
      `Stereo width ${Number.isFinite(image.widthDb) ? `${image.widthDb.toFixed(1)} dB` : 'is unbounded'} is outside [${min}, ${max}] dB.`,
    );
  }
  return image;
}

/** Fail unless the stereo correlation is at least `minCorrelation` (phase-cancellation check). */
export function assertStereoCorrelationAbove(
  buffer: AudioBuffer,
  minCorrelation: number,
  window?: TimeWindow,
): StereoImage {
  const image = stereoImage(buffer, window);
  if (!(image.correlation >= minCorrelation)) {
    throw new Error(
      `Stereo correlation ${image.correlation.toFixed(2)} is below ${minCorrelation}: part of the image is out of phase.`,
    );
  }
  return image;
}

// --- Variation over time ----------------------------------------------------

/** How much the sound's level and brightness move across consecutive windows. */
export interface Variation {
  /** Windows analysed (0 when the render is shorter than one window). */
  readonly windows: number;
  /** Largest minus smallest window level, dB. */
  readonly levelSpreadDb: number;
  /** Largest minus smallest window centroid, Hz. */
  readonly centroidSpreadHz: number;
  /** Mean absolute level change per minute across consecutive windows, dB/min. */
  readonly levelChangePerMinuteDb: number;
  /** Mean absolute centroid change per minute across consecutive windows, Hz/min. */
  readonly centroidChangePerMinuteHz: number;
}

/**
 * How much the level and spectral centroid move between consecutive windows of
 * `windowSeconds`. The per-minute rates are the mean absolute window-to-window change scaled to
 * a minute: a static patch reads 0, a slow evolving mode reads a small positive value, and a
 * stepping or rapidly sweeping sound reads large. Silent windows are ignored.
 */
export function variationOverTime(
  buffer: AudioBuffer,
  windowSeconds: number,
  span?: TimeWindow,
): Variation {
  const levels = levelOverTime(buffer, windowSeconds, span);
  const centroids = spectralCentroidOverTime(buffer, windowSeconds, span);
  const count = Math.min(levels.length, centroids.length);
  const levelDb: number[] = [];
  const centroidHz: number[] = [];
  const audible: boolean[] = [];
  for (let i = 0; i < count; i++) {
    const level = levels[i];
    const centroid = centroids[i];
    if (!level || !centroid) continue;
    audible.push(level.rms > 0);
    levelDb.push(level.rms > 0 ? 20 * Math.log10(level.rms) : -Infinity);
    centroidHz.push(centroid.centroidHz);
  }
  const pairs: { level: number; centroid: number }[] = [];
  for (let i = 0; i + 1 < count; i++) {
    if (!audible[i] || !audible[i + 1]) continue;
    const levelChange = Math.abs((levelDb[i + 1] ?? 0) - (levelDb[i] ?? 0));
    const centroidChange = Math.abs((centroidHz[i + 1] ?? 0) - (centroidHz[i] ?? 0));
    pairs.push({ level: levelChange, centroid: centroidChange });
  }
  const scale = 60 / Math.max(windowSeconds, 1e-9);
  const mean = (values: number[]) =>
    values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
  const audibleLevels = levelDb.filter((_, i) => audible[i]);
  const audibleCentroids = centroidHz.filter((_, i) => audible[i]);
  return {
    windows: count,
    levelSpreadDb:
      audibleLevels.length === 0 ? 0 : Math.max(...audibleLevels) - Math.min(...audibleLevels),
    centroidSpreadHz:
      audibleCentroids.length === 0
        ? 0
        : Math.max(...audibleCentroids) - Math.min(...audibleCentroids),
    levelChangePerMinuteDb: mean(pairs.map((pair) => pair.level)) * scale,
    centroidChangePerMinuteHz: mean(pairs.map((pair) => pair.centroid)) * scale,
  };
}

/** Bounds for a mode's rate of change. Either side of each rate may be omitted. */
export interface VariationLimits {
  readonly levelChangePerMinute?: Partial<Range>;
  readonly centroidChangePerMinute?: Partial<Range>;
}

/**
 * Fail unless both rates of change sit inside their bounds. At least one minimum is the
 * "not static" check; a maximum is the "never evolves too fast" check.
 */
export function assertVariationWithin(
  buffer: AudioBuffer,
  limits: VariationLimits,
  windowSeconds: number,
  span?: TimeWindow,
): Variation {
  const variation = variationOverTime(buffer, windowSeconds, span);
  const checks: readonly [string, number, Partial<Range> | undefined][] = [
    ['Level change', variation.levelChangePerMinuteDb, limits.levelChangePerMinute],
    ['Centroid change', variation.centroidChangePerMinuteHz, limits.centroidChangePerMinute],
  ];
  for (const [name, value, range] of checks) {
    if (!range) continue;
    const { min = -Infinity, max = Infinity } = range;
    if (!(value >= min && value <= max)) {
      throw new Error(
        `${name} ${value.toFixed(2)} per minute is outside [${min}, ${max}] (windows ${variation.windows}, level ${variation.levelSpreadDb.toFixed(2)} dB, centroid ${variation.centroidSpreadHz.toFixed(1)} Hz).`,
      );
    }
  }
  return variation;
}

// --- Repetition -------------------------------------------------------------

/**
 * Similarity at which a long-range feature pattern counts as a repeat. Exact loops score 1;
 * slow evolution and unrelated material stay well below 0.97.
 */
export const MAX_REPETITION_CORRELATION = 0.97;

/** Minimum number of overlapping feature-window pairs before a lag is judged. */
const REPETITION_MIN_PAIRS = 8;

export interface RepetitionOptions {
  /** Feature-window length, seconds. Default 4. */
  readonly windowSeconds?: number;
  /** Hop between feature windows, seconds. Default 2. */
  readonly hopSeconds?: number;
  /** Shortest lag considered, seconds. Default 60 (catches long-form loops, not slow LFOs). */
  readonly minLagSeconds?: number;
  /** Longest lag considered, seconds. Default min(duration/2, 180). */
  readonly maxLagSeconds?: number;
}

/** The strongest long-range repeat found, if any. */
export interface Repetition {
  /** Strongest correlation of the detrended feature envelope at any lag, −1..1. */
  readonly correlation: number;
  /** Lag at which it occurs, seconds. */
  readonly lagSeconds: number;
  /** Feature windows analysed. */
  readonly windows: number;
}

/** Feature vector for one analysis window: level, brightness and coarse band balance. */
function repetitionFeatures(buffer: AudioBuffer, from: number, to: number): number[] {
  const level = 20 * Math.log10(Math.max(rmsOf(buffer, { from, to }), 1e-9));
  const center = (from + to) / 2;
  const half = Math.min(0.125, (to - from) / 2);
  const power = powerSpectrum(buffer, { from: center - half, to: center + half });
  const binHz = buffer.sampleRate / FFT_SIZE;
  return [
    level,
    centroidOf(power, binHz),
    shareOf(power, binHz, { toHz: LOW_MID_EDGE_HZ }),
    shareOf(power, binHz, { fromHz: LOW_MID_EDGE_HZ, toHz: MID_HIGH_EDGE_HZ }),
    shareOf(power, binHz, { fromHz: MID_HIGH_EDGE_HZ }),
  ];
}

/**
 * Look for a long-range repeat in a render: a loop, an audible return of the same pattern, or
 * a near-exact recurrence of the spectral/level envelope. Each feature window contributes
 * level, centroid and low/mid/high balance. Each feature series is detrended (a moving average
 * twice the longest lag is removed) and normalised, so slow, one-way evolution cannot look like
 * a loop; the remaining patterns are correlated at every lag in the range.
 *
 * This is for long-form repetition. Short rhythmic patterns are `assertNoPeriodicity`'s job.
 */
export function repetition(buffer: AudioBuffer, options: RepetitionOptions = {}): Repetition {
  const windowSeconds = options.windowSeconds ?? 4;
  const hopSeconds = options.hopSeconds ?? 2;
  const minLagSeconds = options.minLagSeconds ?? 60;
  const maxLagSeconds = options.maxLagSeconds ?? Math.min(buffer.duration / 2, 180);
  const vectors: number[][] = [];
  for (let start = 0; start + windowSeconds <= buffer.duration + 1e-9; start += hopSeconds) {
    vectors.push(repetitionFeatures(buffer, start, start + windowSeconds));
  }
  const featureCount = vectors[0]?.length ?? 0;
  const minSteps = Math.max(1, Math.round(minLagSeconds / hopSeconds));
  const maxSteps = Math.min(
    Math.max(0, vectors.length - REPETITION_MIN_PAIRS),
    Math.round(maxLagSeconds / hopSeconds),
  );
  if (vectors.length < REPETITION_MIN_PAIRS + 1 || maxSteps < minSteps || featureCount === 0) {
    return { correlation: 0, lagSeconds: 0, windows: vectors.length };
  }

  // Remove slow trends so gradual evolution cannot correlate with itself, then z-score each
  // feature so level in dB and a band share contribute comparably.
  const halfWindow = Math.max(1, Math.round(maxLagSeconds / hopSeconds));
  const normalised: number[][] = vectors.map(() => new Array<number>(featureCount).fill(0));
  for (let feature = 0; feature < featureCount; feature++) {
    const raw = vectors.map((vector) => vector[feature] ?? 0);
    const detrended = raw.map((value, index) => {
      const lo = Math.max(0, index - halfWindow);
      const hi = Math.min(raw.length, index + halfWindow + 1);
      let sum = 0;
      for (let i = lo; i < hi; i++) sum += raw[i] ?? 0;
      return value - sum / (hi - lo);
    });
    const mean = detrended.reduce((sum, value) => sum + value, 0) / detrended.length;
    const centred = detrended.map((value) => value - mean);
    const deviation = Math.sqrt(
      centred.reduce((sum, value) => sum + value * value, 0) / centred.length,
    );
    if (!(deviation > 1e-9)) continue;
    for (let i = 0; i < centred.length; i++) {
      const row = normalised[i];
      if (row) row[feature] = (centred[i] ?? 0) / deviation;
    }
  }

  let best: { correlation: number; lagSeconds: number } = { correlation: 0, lagSeconds: 0 };
  for (let lag = minSteps; lag <= maxSteps; lag++) {
    let cross = 0;
    let a = 0;
    let b = 0;
    let pairs = 0;
    for (let i = 0; i + lag < normalised.length; i++) {
      const x = normalised[i];
      const y = normalised[i + lag];
      if (!x || !y) continue;
      for (let feature = 0; feature < featureCount; feature++) {
        const xv = x[feature] ?? 0;
        const yv = y[feature] ?? 0;
        cross += xv * yv;
        a += xv * xv;
        b += yv * yv;
        pairs++;
      }
    }
    if (pairs < featureCount * REPETITION_MIN_PAIRS || a <= 0 || b <= 0) continue;
    const correlation = cross / Math.sqrt(a * b);
    if (correlation > best.correlation) {
      best = { correlation, lagSeconds: lag * hopSeconds };
    }
  }
  return { ...best, windows: vectors.length };
}

/**
 * Fail if the render repeats a long-range pattern at any lag in the range. Returns the
 * strongest match. Exact loops fail; slow, one-way evolution passes.
 */
export function assertNoRepetition(
  buffer: AudioBuffer,
  options: RepetitionOptions = {},
  maxCorrelation = MAX_REPETITION_CORRELATION,
): Repetition {
  const result = repetition(buffer, options);
  if (result.correlation > maxCorrelation) {
    throw new Error(
      `Repeat found every ${result.lagSeconds.toFixed(1)}s (correlation ${result.correlation.toFixed(3)}, limit ${maxCorrelation}): the render loops.`,
    );
  }
  return result;
}

/**
 * Oversampling factor for true-peak estimation. 4× catches inter-sample peaks to within about
 * 0.5 dB, the margin ITU-R BS.1770's true-peak meter works to.
 */
export const TRUE_PEAK_OVERSAMPLING = 4;
/** Taps either side of each interpolated point (windowed sinc). */
const TRUE_PEAK_HALF_TAPS = 16;

/** One phase of a Hann-windowed sinc interpolator, for the point `fraction` past a sample. */
function interpolatorPhase(fraction: number): Float64Array {
  const taps = new Float64Array(2 * TRUE_PEAK_HALF_TAPS);
  for (let i = 0; i < taps.length; i++) {
    const x = i - TRUE_PEAK_HALF_TAPS + 1 - fraction;
    const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
    const window = 0.5 + 0.5 * Math.cos((Math.PI * x) / TRUE_PEAK_HALF_TAPS);
    taps[i] = sinc * window;
  }
  return taps;
}

/**
 * True peak (linear, all channels): the largest magnitude of the signal reconstructed between
 * samples, by 4× windowed-sinc oversampling. A sample peak can sit well under 0 dBFS while
 * the waveform between samples goes over, which is what clips a DAC or a lossy encoder.
 */
export function truePeak(buffer: AudioBuffer, window?: TimeWindow): number {
  const [from, to] = sampleRange(buffer, window);
  const phases = Array.from({ length: TRUE_PEAK_OVERSAMPLING - 1 }, (_, k) =>
    interpolatorPhase((k + 1) / TRUE_PEAK_OVERSAMPLING),
  );
  let peak = 0;
  for (const data of channels(buffer)) {
    for (let n = from; n < to; n++) {
      peak = Math.max(peak, Math.abs(data[n] ?? 0));
      for (const taps of phases) {
        let sum = 0;
        for (let i = 0; i < taps.length; i++) {
          sum += (data[n + i - TRUE_PEAK_HALF_TAPS + 1] ?? 0) * (taps[i] ?? 0);
        }
        peak = Math.max(peak, Math.abs(sum));
      }
    }
  }
  return peak;
}

/** Fail unless the true peak in the window stays under `ceiling` (linear). Returns it. */
export function assertTruePeakBelow(
  buffer: AudioBuffer,
  ceiling: number,
  window?: TimeWindow,
): number {
  const peak = truePeak(buffer, window);
  if (!(peak < ceiling)) {
    throw new Error(`True peak ${dbfs(peak)} reaches the ceiling ${dbfs(ceiling)}.`);
  }
  return peak;
}

/**
 * Largest jump in loudness between consecutive short windows (LU), the measure of an abrupt
 * change the ear hears as a jolt even when no single sample clicks. Windows of `windowSeconds`
 * (1 s by default: short enough to catch a step, long enough to ignore a texture event).
 */
export function largestLoudnessJump(
  buffer: AudioBuffer,
  windowSeconds = 1,
  span?: TimeWindow,
): {
  readonly jumpLu: number;
  readonly at: number;
} {
  const windows = shortTermLoudness(buffer, windowSeconds, span);
  let jumpLu = 0;
  let at = 0;
  for (let i = 1; i < windows.length; i++) {
    const [before, after] = [windows[i - 1], windows[i]];
    // Below the absolute gate is silence: fading into or out of it isn't a jump in what's heard.
    const heard = (lufs: number | undefined) =>
      lufs !== undefined && Number.isFinite(lufs) && lufs > LOUDNESS_ABSOLUTE_GATE_LUFS;
    if (!before || !after || !heard(before.lufs) || !heard(after.lufs)) continue;
    const jump = Math.abs(after.lufs - before.lufs);
    if (jump > jumpLu) {
      jumpLu = jump;
      at = after.from;
    }
  }
  return { jumpLu, at };
}

/** Fail if loudness jumps more than `maxLu` between consecutive windows. Returns the largest. */
export function assertNoLoudnessJump(
  buffer: AudioBuffer,
  maxLu: number,
  span?: TimeWindow,
  windowSeconds = 1,
): number {
  const { jumpLu, at } = largestLoudnessJump(buffer, windowSeconds, span);
  if (jumpLu > maxLu) {
    throw new Error(
      `Loudness jumps ${jumpLu.toFixed(2)} LU at ${at.toFixed(1)}s (limit ${maxLu} LU).`,
    );
  }
  return jumpLu;
}

/**
 * The five bands the listening audit reads (handoff 8): sub (felt, not heard on small
 * speakers), low (body), low-mid (warmth, or mud), presence (where harshness lives) and air.
 * Gaps between them are deliberate: the audit asks about these regions, not the whole spectrum.
 */
export const LISTENING_BANDS: readonly NamedBand[] = [
  { name: 'sub', fromHz: 20, toHz: 60 },
  { name: 'low', fromHz: 60, toHz: 250 },
  { name: 'lowMid', fromHz: 250, toHz: 800 },
  { name: 'presence', fromHz: 2000, toHz: 5000 },
  { name: 'air', fromHz: 10_000, toHz: 20_000 },
];
