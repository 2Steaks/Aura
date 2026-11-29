/**
 * Algorithmic reverb (ADR 0020): a feedback delay network, the reduced tier's room. It costs
 * a small fraction of the convolver's work and doesn't get dearer with a longer decay, so the
 * reduced tier keeps the Soundscape's full room length.
 *
 *   input (stereo) → pre-delay → four series all-passes per channel (diffusion: a soft, dense
 *   onset instead of discrete echoes) → eight delay lines, each read with a slow sub-millisecond
 *   wander (no metallic ringing), through a one-pole low-pass (highs die first, and each pass
 *   darkens the tail further, as in a real room) and its decay gain, mixed by an 8 × 8 Hadamard
 *   matrix back into the lines → two orthogonal output taps, cross-blended to the convolver
 *   tail's L/R correlation (wide, mono-safe).
 *
 * Each line's loop gain gives −60 dB after `decaySeconds` at low frequencies. `gain` scales the
 * output so each input channel's impulse response carries unit energy across both outputs:
 * like the convolver's unit-energy IR, a send level means the same thing in either room,
 * however correlated the input is (`normalisedGain` measures it).
 *
 * Pure and allocation-free after construction: the AudioWorklet processor calls `process` on
 * the audio thread. No imports, so the worklet bundle stays self-contained (as colours.ts).
 */

export interface ReverbRoom {
  /** Decay to −60 dB at low frequencies, seconds. */
  readonly decaySeconds: number;
  /** The loop low-pass sits at twice this (the convolver tail's starting brightness). */
  readonly dampingHz: number;
  readonly preDelaySeconds: number;
  /** Output scale: unit-energy impulse response per channel when set by `normalisedGain`. */
  readonly gain: number;
}

/** The seeded draws, made on the main thread from the Random source (none on the audio thread). */
export interface ReverbVoicing {
  /** One wander phase (0–1) and rate (Hz) per delay line. */
  readonly phases: readonly number[];
  readonly ratesHz: readonly number[];
}

/** Delay line lengths, ms: unrelated to one another, so their echoes never line up. */
const LINE_MS = [43.1, 51.7, 59.3, 67.9, 76.3, 83.9, 93.7, 101.9] as const;
export const LINES = LINE_MS.length;
/** Slow wander of each line's read point, ± ms: enough to blur ringing, ~1 cent of pitch. */
const WANDER_MS = 0.35;
export const WANDER_RATE_HZ = { min: 0.07, max: 0.23 } as const;
/** Input diffusers, ms (left; the right channel's are this × `RIGHT_DIFFUSER_RATIO`). */
const DIFFUSER_MS = [4.77, 3.59, 12.73, 9.31] as const;
const RIGHT_DIFFUSER_RATIO = 1.071;
const DIFFUSER_GAIN = 0.7;
/** Longest pre-delay the room accepts, seconds (the Soundscape bounds allow 0.12). */
const MAX_PRE_DELAY_SECONDS = 0.15;
/** The convolver tail's L/R correlation (impulse-response.ts): cross-blend to match it. */
const CHANNEL_CORRELATION = 0.25;
/** Cross-blend k for a correlation c between orthogonal taps: c = 2k / (1 + k²). */
const CROSS = (1 - Math.sqrt(1 - CHANNEL_CORRELATION ** 2)) / CHANNEL_CORRELATION;
const CROSS_NORM = 1 / Math.sqrt(1 + CROSS * CROSS);
/** The loop low-pass's cutoff relative to the damping frequency. */
const DAMPING_RATIO = 2;
/** Below this a filter state is flushed to zero, so a decayed tail never goes denormal. */
const FLUSH = 1e-20;

/** Output taps: two orthogonal ±1 patterns over the eight lines. */
const TAP_LEFT = [1, -1, 1, -1, 1, -1, 1, -1] as const;
const TAP_RIGHT = [1, 1, -1, -1, 1, 1, -1, -1] as const;
/**
 * Input signs into the lines (left feeds lines 0–3, right 4–7), chosen against the taps so
 * the first pass keeps left → left and right → right, as the convolver does: the left input's
 * signs sum to zero on the right tap and the right input's on the left tap. The matrix spreads
 * every later pass across both.
 */
const INPUT_SIGN = [1, -1, 1, -1, 1, 1, -1, -1] as const;

class AllPass {
  private readonly buffer: Float64Array;
  private index = 0;
  constructor(samples: number) {
    this.buffer = new Float64Array(Math.max(1, samples));
  }
  reset(): void {
    this.buffer.fill(0);
    this.index = 0;
  }
  tick(input: number): number {
    const delayed = this.buffer[this.index] ?? 0;
    const into = input + DIFFUSER_GAIN * delayed;
    const out = delayed - DIFFUSER_GAIN * into;
    this.buffer[this.index] = Math.abs(into) < FLUSH ? 0 : into;
    this.index = this.index + 1 === this.buffer.length ? 0 : this.index + 1;
    return out;
  }
}

export class FeedbackDelayReverb {
  private readonly rate: number;
  private readonly lines: Float64Array[];
  private readonly lineSamples: Float64Array;
  private readonly wanderSamples: number;
  private readonly writeIndex: Int32Array;
  private readonly phase: Float64Array;
  private readonly phaseStep: Float64Array;
  private readonly lowPass = new Float64Array(LINES);
  private readonly decay = new Float64Array(LINES);
  private readonly mix = new Float64Array(LINES);
  private readonly read = new Float64Array(LINES);
  private readonly diffuseLeft: AllPass[];
  private readonly diffuseRight: AllPass[];
  private readonly preLeft: Float64Array;
  private readonly preRight: Float64Array;
  private preIndex = 0;
  private preDelay = 0;
  private coefficient = 0;
  private gain = 0;

  constructor(sampleRate: number, voicing: ReverbVoicing, room: ReverbRoom) {
    this.rate = sampleRate;
    this.wanderSamples = (WANDER_MS / 1000) * sampleRate;
    this.lineSamples = Float64Array.from(LINE_MS, (ms) => (ms / 1000) * sampleRate);
    // Room for the longest read: the line plus its wander plus the interpolation's neighbour.
    this.lines = LINE_MS.map(
      (_, i) => new Float64Array(Math.ceil((this.lineSamples[i] ?? 0) + this.wanderSamples) + 2),
    );
    this.writeIndex = new Int32Array(LINES);
    this.phase = Float64Array.from({ length: LINES }, (_, i) => voicing.phases[i] ?? 0);
    this.phaseStep = Float64Array.from(
      { length: LINES },
      (_, i) => (voicing.ratesHz[i] ?? WANDER_RATE_HZ.min) / sampleRate,
    );
    this.diffuseLeft = DIFFUSER_MS.map((ms) => new AllPass(Math.round((ms / 1000) * sampleRate)));
    this.diffuseRight = DIFFUSER_MS.map(
      (ms) => new AllPass(Math.round(((ms * RIGHT_DIFFUSER_RATIO) / 1000) * sampleRate)),
    );
    const preLength = Math.ceil(MAX_PRE_DELAY_SECONDS * sampleRate) + 1;
    this.preLeft = new Float64Array(preLength);
    this.preRight = new Float64Array(preLength);
    this.configure(room);
  }

  /** Take a new room. Call while the input is silent; `reset` clears what still rings. */
  configure(room: ReverbRoom): void {
    for (let i = 0; i < LINES; i++) {
      // −60 dB (× 10⁻³) after `decaySeconds`, in steps of this line's length.
      this.decay[i] = 10 ** ((-3 * (this.lineSamples[i] ?? 0)) / (room.decaySeconds * this.rate));
    }
    const cutoff = Math.min(this.rate * 0.45, room.dampingHz * DAMPING_RATIO);
    this.coefficient = 1 - Math.exp((-2 * Math.PI * cutoff) / this.rate);
    this.preDelay = Math.min(
      this.preLeft.length - 1,
      Math.max(0, Math.round(room.preDelaySeconds * this.rate)),
    );
    this.gain = room.gain;
  }

  reset(): void {
    for (const line of this.lines) line.fill(0);
    this.writeIndex.fill(0);
    this.lowPass.fill(0);
    for (const diffuser of this.diffuseLeft) diffuser.reset();
    for (const diffuser of this.diffuseRight) diffuser.reset();
    this.preLeft.fill(0);
    this.preRight.fill(0);
    this.preIndex = 0;
  }

  /**
   * Render `frames` samples. A missing input channel (nothing connected) is silence; a missing
   * right channel takes the left.
   */
  process(
    inLeft: Float32Array | undefined,
    inRight: Float32Array | undefined,
    outLeft: Float32Array,
    outRight: Float32Array,
    frames: number,
  ): void {
    const { lines, read, mix, lowPass, decay, coefficient } = this;
    const preLength = this.preLeft.length;
    const outScale = (this.gain * CROSS_NORM) / Math.sqrt(LINES);
    for (let n = 0; n < frames; n++) {
      // Pre-delay, then diffusion.
      const rawLeft = inLeft ? (inLeft[n] ?? 0) : 0;
      const rawRight = inRight ? (inRight[n] ?? 0) : rawLeft;
      this.preLeft[this.preIndex] = rawLeft;
      this.preRight[this.preIndex] = rawRight;
      let from = this.preIndex - this.preDelay;
      if (from < 0) from += preLength;
      let left = this.preLeft[from] ?? 0;
      let right = this.preRight[from] ?? 0;
      this.preIndex = this.preIndex + 1 === preLength ? 0 : this.preIndex + 1;
      for (const diffuser of this.diffuseLeft) left = diffuser.tick(left);
      for (const diffuser of this.diffuseRight) right = diffuser.tick(right);

      // Read each line at its wandering delay (linear interpolation), damp and decay it.
      let tapLeft = 0;
      let tapRight = 0;
      for (let i = 0; i < LINES; i++) {
        const line = lines[i] as Float64Array;
        const size = line.length;
        let phase = (this.phase[i] ?? 0) + (this.phaseStep[i] ?? 0);
        if (phase >= 1) phase -= 1;
        this.phase[i] = phase;
        const delay =
          (this.lineSamples[i] ?? 0) + this.wanderSamples * Math.sin(2 * Math.PI * phase);
        let position = (this.writeIndex[i] ?? 0) - delay;
        if (position < 0) position += size;
        const whole = Math.floor(position);
        const fraction = position - whole;
        const a = line[whole] ?? 0;
        const b = line[whole + 1 === size ? 0 : whole + 1] ?? 0;
        const value = a + (b - a) * fraction;
        read[i] = value;
        tapLeft += (TAP_LEFT[i] ?? 0) * value;
        tapRight += (TAP_RIGHT[i] ?? 0) * value;
        let state = (lowPass[i] ?? 0) + coefficient * (value - (lowPass[i] ?? 0));
        if (state < FLUSH && state > -FLUSH) state = 0;
        lowPass[i] = state;
        mix[i] = state * (decay[i] ?? 0);
      }

      // 8-point fast Walsh–Hadamard transform, scaled to stay energy-preserving.
      for (let width = 1; width < LINES; width *= 2) {
        for (let start = 0; start < LINES; start += width * 2) {
          for (let k = start; k < start + width; k++) {
            const x = mix[k] ?? 0;
            const y = mix[k + width] ?? 0;
            mix[k] = x + y;
            mix[k + width] = x - y;
          }
        }
      }
      const norm = 1 / Math.sqrt(LINES);
      for (let i = 0; i < LINES; i++) {
        const line = lines[i] as Float64Array;
        const input = i < LINES / 2 ? left : right;
        const write = this.writeIndex[i] ?? 0;
        line[write] = (mix[i] ?? 0) * norm + (INPUT_SIGN[i] ?? 0) * input;
        this.writeIndex[i] = write + 1 === line.length ? 0 : write + 1;
      }

      outLeft[n] = (tapLeft + CROSS * tapRight) * outScale;
      outRight[n] = (tapRight + CROSS * tapLeft) * outScale;
    }
  }
}

/** Measured impulse response this long, seconds; the tail beyond it is extrapolated. */
const MEASURE_SECONDS = 0.6;
/** The decay rate is read from the mean square over these two windows, seconds. */
const SLOPE_WINDOWS = [
  [0.35, 0.45],
  [0.5, 0.6],
] as const;

/**
 * The output gain that gives `room` a unit-energy impulse response per input channel (summed
 * over both outputs, averaged over the two inputs): an uncorrelated stereo input then comes
 * out at the level it went in, as through the convolver. It renders the first
 * `MEASURE_SECONDS` of each response and adds the tail's energy from the decay rate measured
 * at its end: a few milliseconds of main-thread work, instead of rendering the whole decay.
 */
export function normalisedGain(
  sampleRate: number,
  voicing: ReverbVoicing,
  room: Omit<ReverbRoom, 'gain'>,
): number {
  const frames = Math.round(MEASURE_SECONDS * sampleRate);
  const impulse = new Float32Array(frames);
  impulse[0] = 1;
  const silence = new Float32Array(frames);
  const respond = (fromLeft: boolean) => {
    const reverb = new FeedbackDelayReverb(sampleRate, voicing, { ...room, gain: 1 });
    const left = new Float32Array(frames);
    const right = new Float32Array(frames);
    reverb.process(fromLeft ? impulse : silence, fromLeft ? silence : impulse, left, right, frames);
    return [left, right] as const;
  };
  const meanSquare = (data: Float32Array, [from, to]: readonly [number, number]) => {
    const start = Math.round(from * sampleRate);
    const end = Math.round(to * sampleRate);
    let sum = 0;
    for (let i = start; i < end; i++) sum += (data[i] ?? 0) ** 2;
    return sum / Math.max(1, end - start);
  };
  const energyOf = (data: Float32Array) => {
    let measured = 0;
    for (const sample of data) measured += sample * sample;
    const [early, late] = SLOPE_WINDOWS.map((window) => meanSquare(data, window)) as [
      number,
      number,
    ];
    const gap = (SLOPE_WINDOWS[1][0] - SLOPE_WINDOWS[0][0]) * sampleRate;
    // Mean square falls by `ratio` per `gap` samples: per-sample factor r, tail Σ late·rᵏ.
    const ratio = early > 0 ? Math.min(0.999999, late / early) : 0;
    const perSample = ratio > 0 ? ratio ** (1 / gap) : 0;
    // From the late window's centre on to the end of the measurement, then summed onwards.
    const toEnd = (MEASURE_SECONDS - (SLOPE_WINDOWS[1][0] + SLOPE_WINDOWS[1][1]) / 2) * sampleRate;
    const atEnd = late * perSample ** toEnd;
    const tail = perSample > 0 && perSample < 1 ? (atEnd * perSample) / (1 - perSample) : 0;
    return measured + tail;
  };
  const responses = [...respond(true), ...respond(false)];
  const energy = responses.reduce((sum, response) => sum + energyOf(response), 0) / 2;
  return energy > 0 ? 1 / Math.sqrt(energy) : 0;
}
