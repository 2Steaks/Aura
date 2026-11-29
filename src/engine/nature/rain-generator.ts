/**
 * Rain, sample by sample (ADR 0019): a field of individual drops over a soft bed. Shared by
 * the nature AudioWorklet processor and its buffer fallback, so both make the same sound.
 * Pure, seeded and allocation-free per sample: the worklet calls it on the audio thread.
 *
 * Rain is recognisable by its transients rather than its spectrum: steady filtered noise reads
 * as hiss or a waterfall, while the same spectrum made of thousands of tiny impacts reads as
 * rain. So most of the sound is drops:
 *
 * - **Patter**: hundreds of tiny, dull impacts a second, everywhere in the stereo field. Each is
 *   a burst of noise a millisecond or two long through its own low-pass. Together they make the
 *   sizzle of rain on leaves and ground.
 * - **Near drops**: a dozen or so a second, louder and longer, some landing in water as a
 *   bubble (a short decaying sine whose pitch rises, as a Minnaert bubble does). They give the
 *   rain a near field, so it sounds like rain around you rather than a distant wash.
 * - **Bed**: quiet pink noise, the far rain too dense to hear as drops.
 *
 * Every drop has a short attack rather than a step, so no drop is a click, and nothing is
 * louder than gentle. Intensity wanders slowly (heavier, lighter) over tens of seconds,
 * changing how many drops fall, not only how loud they are.
 */
import { stereoNoise, whiteNoise } from '../noise/colours.ts';

/** Drops that can sound at once. Arrivals finding the pool full are skipped. */
const VOICES = 48;
/** Every drop rises over this long: fast enough to read as an impact, never a step. */
const ATTACK_SECONDS = 0.0005;

interface DropKind {
  /** Mean arrivals a second at full intensity. */
  readonly rate: number;
  /** Peak amplitude, log-uniform between these. */
  readonly amplitude: readonly [number, number];
  /** Decay to −60 dB, seconds, uniform between these. */
  readonly decay: readonly [number, number];
  /** Low-pass cutoff of the noise burst, Hz, log-uniform between these. */
  readonly cutoffHz: readonly [number, number];
  /** Share of drops that land in water: a rising bubble instead of a noise burst. */
  readonly bubbles: number;
  /** How fast this kind thins out as intensity falls (rate × intensity^this). */
  readonly intensityCurve: number;
}

const PATTER: DropKind = {
  rate: 900,
  amplitude: [0.01, 0.05],
  decay: [0.002, 0.008],
  cutoffHz: [1800, 6000],
  bubbles: 0,
  intensityCurve: 1.5,
};

const NEAR: DropKind = {
  rate: 16,
  amplitude: [0.04, 0.16],
  decay: [0.01, 0.035],
  cutoffHz: [900, 3500],
  bubbles: 0.2,
  intensityCurve: 1,
};

/** Bubble pitch at the start, Hz, and how far it rises over its life (a ratio). */
const BUBBLE_HZ: readonly [number, number] = [1400, 3600];
const BUBBLE_RISE = 1.35;
/** Bubbles are pure tones: kept below the noise drops so they glint rather than ping. */
const BUBBLE_LEVEL = 0.35;

const BED_LEVEL = 0.55;

/** Intensity wanders between these, gliding to a new target every so often. */
const INTENSITY: readonly [number, number] = [0.55, 1];
const INTENSITY_HOLD_SECONDS: readonly [number, number] = [6, 18];
const INTENSITY_GLIDE_SECONDS = 8;

/** Output scale: brings the sum to about RMS 0.1, like the noise colours. */
const OUTPUT_GAIN = 1.4;

export interface RainStream {
  next(): void;
  left: number;
  right: number;
}

export function rainStream(seed: number, sampleRate: number): RainStream {
  const random01 = (() => {
    const white = whiteNoise(seed ^ 0x51ed270b);
    return () => (white() + 1) / 2;
  })();
  const burst = whiteNoise(seed ^ 0x2545f491);
  const bed = stereoNoise('pink', seed ^ 0x68e31da4);
  const between = (range: readonly [number, number]) =>
    range[0] + (range[1] - range[0]) * random01();
  const logBetween = (range: readonly [number, number]) =>
    range[0] * (range[1] / range[0]) ** random01();
  /** Samples to the next arrival of a Poisson process at `rate` per second. */
  const gap = (rate: number) => (-Math.log(1 - random01()) / Math.max(rate, 1e-6)) * sampleRate;

  const attackStep = 1 / Math.max(1, ATTACK_SECONDS * sampleRate);
  // Per-voice state, preallocated.
  const active = new Uint8Array(VOICES);
  const bubble = new Uint8Array(VOICES);
  const rise = new Float32Array(VOICES);
  const envelope = new Float32Array(VOICES);
  const decay = new Float32Array(VOICES);
  const amplitude = new Float32Array(VOICES);
  const panLeft = new Float32Array(VOICES);
  const panRight = new Float32Array(VOICES);
  const lowpass = new Float32Array(VOICES);
  const lowpassState = new Float32Array(VOICES);
  const phase = new Float32Array(VOICES);
  const phaseStep = new Float32Array(VOICES);
  const phaseGrowth = new Float32Array(VOICES);

  function trigger(kind: DropKind): void {
    let v = 0;
    while (v < VOICES && active[v]) v++;
    if (v === VOICES) return;
    active[v] = 1;
    rise[v] = 0;
    envelope[v] = 0;
    const life = between(kind.decay);
    // −60 dB over the drop's life.
    decay[v] = Math.exp(Math.log(0.001) / (life * sampleRate));
    amplitude[v] = logBetween(kind.amplitude);
    const pan = (random01() * Math.PI) / 2;
    panLeft[v] = Math.cos(pan);
    panRight[v] = Math.sin(pan);
    lowpass[v] = 1 - Math.exp((-2 * Math.PI * logBetween(kind.cutoffHz)) / sampleRate);
    lowpassState[v] = 0;
    const isBubble = random01() < kind.bubbles;
    bubble[v] = isBubble ? 1 : 0;
    if (isBubble) {
      phase[v] = 0;
      phaseStep[v] = (2 * Math.PI * logBetween(BUBBLE_HZ)) / sampleRate;
      phaseGrowth[v] = BUBBLE_RISE ** (1 / (life * sampleRate));
      amplitude[v] = (amplitude[v] ?? 0) * BUBBLE_LEVEL;
    }
  }

  let intensity = between(INTENSITY);
  let intensityTarget = intensity;
  let untilNewTarget = between(INTENSITY_HOLD_SECONDS) * sampleRate;
  const glide = 1 - Math.exp(-1 / (INTENSITY_GLIDE_SECONDS * sampleRate));
  let untilPatter = gap(PATTER.rate * intensity ** PATTER.intensityCurve);
  let untilNear = gap(NEAR.rate * intensity ** NEAR.intensityCurve);

  const stream: RainStream = {
    left: 0,
    right: 0,
    next() {
      if (--untilNewTarget <= 0) {
        intensityTarget = between(INTENSITY);
        untilNewTarget = between(INTENSITY_HOLD_SECONDS) * sampleRate;
      }
      intensity += (intensityTarget - intensity) * glide;
      if (--untilPatter <= 0) {
        trigger(PATTER);
        untilPatter += gap(PATTER.rate * intensity ** PATTER.intensityCurve);
      }
      if (--untilNear <= 0) {
        trigger(NEAR);
        untilNear += gap(NEAR.rate * intensity ** NEAR.intensityCurve);
      }

      bed.next();
      const bedGain = BED_LEVEL * Math.sqrt(intensity);
      let left = bed.left * bedGain;
      let right = bed.right * bedGain;
      for (let v = 0; v < VOICES; v++) {
        if (!active[v]) continue;
        // Attack: a straight rise to full; then the exponential decay.
        let r = rise[v] ?? 1;
        let env = envelope[v] ?? 0;
        if (r < 1) {
          r = Math.min(1, r + attackStep);
          rise[v] = r;
          env = r;
        } else {
          env *= decay[v] ?? 0;
        }
        envelope[v] = env;
        let sample: number;
        if (bubble[v]) {
          const p = (phase[v] ?? 0) + (phaseStep[v] ?? 0);
          phase[v] = p;
          phaseStep[v] = (phaseStep[v] ?? 0) * (phaseGrowth[v] ?? 1);
          sample = Math.sin(p);
        } else {
          const state =
            (lowpassState[v] ?? 0) + (lowpass[v] ?? 0) * (burst() - (lowpassState[v] ?? 0));
          lowpassState[v] = state;
          sample = state;
        }
        const out = sample * env * (amplitude[v] ?? 0);
        left += out * (panLeft[v] ?? 0);
        right += out * (panRight[v] ?? 0);
        // Below −60 dB of its peak: free the voice.
        if (r >= 1 && env < 0.001) active[v] = 0;
      }
      stream.left = left * OUTPUT_GAIN;
      stream.right = right * OUTPUT_GAIN;
    },
  };
  return stream;
}
