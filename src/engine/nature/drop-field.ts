/**
 * A field of tiny sound events, sample by sample (ADR 0021): the generator behind rain, the
 * brook and the bonfire's crackle. Shared by the nature AudioWorklet processor and its buffer
 * fallback, so both make the same sound. Pure, seeded and allocation-free per sample: the
 * worklet calls it on the audio thread.
 *
 * These sounds are recognisable by their transients rather than their spectrum: steady
 * filtered noise reads as hiss or a waterfall, while the same spectrum made of thousands of
 * tiny events reads as rain, babbling water or a fire. So each sound is a few kinds of event
 * arriving at random (Poisson) times, each kind with its own rate, loudness, length and colour:
 *
 * - a **burst**: a millisecond or more of noise through its own low-pass (a drop on a leaf, a
 *   splash, a crackle of burning wood);
 * - a **bubble**: a short decaying sine whose pitch rises, as an air bubble's does as it nears
 *   the surface (a drop into water, the babble of a stream).
 *
 * Some events come in clusters (a fire crackles in runs). An optional bed of pink noise is the
 * part of the sound too dense to hear as events. Intensity wanders slowly, changing how many
 * events arrive, not only how loud they are. Every event rises over half a millisecond rather
 * than stepping, so no event is a click.
 */
import { stereoNoise, whiteNoise } from '../noise/colours.ts';

type Between = readonly [number, number];

export interface DropKind {
  /** Mean arrivals a second at full intensity. */
  readonly rate: number;
  /** Peak amplitude, log-uniform between these. */
  readonly amplitude: Between;
  /** Decay to −60 dB, seconds, uniform between these. */
  readonly decay: Between;
  /** Low-pass cutoff of a burst, Hz, log-uniform between these. */
  readonly cutoffHz: Between;
  /** Share of events that are bubbles rather than bursts. */
  readonly bubbles: number;
  /** A bubble's starting pitch, Hz (log-uniform), and how far it rises over its life. */
  readonly bubbleHz?: Between;
  readonly bubbleRise?: Between;
  /** Bubbles are pure tones: scaled by this so they glint rather than ping. */
  readonly bubbleLevel?: number;
  /** How fast this kind thins out as intensity falls (rate × intensity^this). */
  readonly intensityCurve: number;
  /** Rise time, seconds (default half a millisecond). Longer is softer-edged. */
  readonly attackSeconds?: number;
  /** Events that come in runs: the chance of a run, its extra events and the gaps, seconds. */
  readonly cluster?: { readonly chance: number; readonly count: Between; readonly gap: Between };
}

export interface DropFieldSpec {
  readonly kinds: readonly DropKind[];
  /** Pink noise under the events, scaled by √intensity; 0 for none. */
  readonly bedLevel: number;
  /** Intensity wanders between these, gliding to a new target every so often. */
  readonly intensity: Between;
  readonly intensityHoldSeconds: Between;
  readonly intensityGlideSeconds: number;
  /** Brings the sum to about RMS 0.1, like the noise colours. */
  readonly outputGain: number;
}

/** Events that can sound at once. Arrivals finding the pool full are skipped. */
const VOICES = 48;
/** Every event rises over this long: fast enough to read as an impact, never a step. */
const ATTACK_SECONDS = 0.0005;
const DEFAULT_BUBBLE_HZ: Between = [1400, 3600];
const DEFAULT_BUBBLE_RISE: Between = [1.35, 1.35];
const DEFAULT_BUBBLE_LEVEL = 0.35;

/**
 * Rain: hundreds of tiny dull impacts a second everywhere in the stereo field (the patter on
 * leaves and ground), a dozen or so nearer, louder drops a second, a fifth of them landing in
 * water, and the far rain as a bed.
 */
export const RAIN: DropFieldSpec = {
  kinds: [
    {
      rate: 900,
      amplitude: [0.01, 0.05],
      decay: [0.002, 0.008],
      cutoffHz: [1800, 6000],
      bubbles: 0,
      intensityCurve: 1.5,
    },
    {
      rate: 16,
      amplitude: [0.04, 0.16],
      decay: [0.01, 0.035],
      cutoffHz: [900, 3500],
      bubbles: 0.2,
      intensityCurve: 1,
    },
  ],
  bedLevel: 0.55,
  intensity: [0.55, 1],
  intensityHoldSeconds: [6, 18],
  intensityGlideSeconds: 8,
  outputGain: 1.4,
};

/**
 * A brook: the babble of a few hundred small bubbles a second, low and rising fast; splashes
 * and trickles as soft bursts; now and then a deeper gurgle; and a quiet bed of moving water.
 * The flow surges and settles over seconds.
 */
export const BROOK: DropFieldSpec = {
  kinds: [
    {
      rate: 260,
      amplitude: [0.02, 0.08],
      decay: [0.012, 0.04],
      cutoffHz: [1000, 1000],
      bubbles: 1,
      bubbleHz: [380, 1300],
      bubbleRise: [1.6, 2.6],
      bubbleLevel: 1,
      intensityCurve: 1,
    },
    {
      rate: 22,
      amplitude: [0.03, 0.1],
      decay: [0.004, 0.016],
      cutoffHz: [1500, 4000],
      bubbles: 0,
      intensityCurve: 1.2,
    },
    {
      rate: 5,
      amplitude: [0.05, 0.12],
      decay: [0.04, 0.09],
      cutoffHz: [1000, 1000],
      bubbles: 1,
      bubbleHz: [170, 360],
      bubbleRise: [1.3, 1.8],
      bubbleLevel: 1,
      intensityCurve: 1,
    },
  ],
  bedLevel: 0.35,
  intensity: [0.7, 1],
  intensityHoldSeconds: [4, 12],
  intensityGlideSeconds: 3,
  outputGain: 1.1,
};

/**
 * A fire's crackle: crisp bursts in runs as resin and moisture burn off, now and then a pop
 * (a knot or a pocket of sap), and the faint ticking of embers. The flames' roar and hiss are
 * native (`bonfire.ts`); this is only the wood. The fire flares and settles over seconds.
 */
export const CRACKLE: DropFieldSpec = {
  kinds: [
    {
      rate: 14,
      amplitude: [0.02, 0.08],
      decay: [0.004, 0.012],
      cutoffHz: [1200, 3500],
      bubbles: 0,
      intensityCurve: 1.5,
      attackSeconds: 0.001,
      cluster: { chance: 0.55, count: [2, 7], gap: [0.004, 0.05] },
    },
    {
      rate: 0.35,
      amplitude: [0.06, 0.14],
      decay: [0.02, 0.06],
      cutoffHz: [600, 1800],
      bubbles: 0,
      intensityCurve: 1,
      attackSeconds: 0.003,
      cluster: { chance: 0.4, count: [1, 3], gap: [0.03, 0.2] },
    },
    {
      rate: 40,
      amplitude: [0.005, 0.02],
      decay: [0.002, 0.005],
      cutoffHz: [2000, 5000],
      bubbles: 0,
      intensityCurve: 1,
    },
  ],
  bedLevel: 0,
  intensity: [0.5, 1],
  intensityHoldSeconds: [3, 10],
  intensityGlideSeconds: 2,
  outputGain: 1.6,
};

export interface StereoStream {
  next(): void;
  left: number;
  right: number;
}

export function dropField(spec: DropFieldSpec, seed: number, sampleRate: number): StereoStream {
  const random01 = (() => {
    const white = whiteNoise(seed ^ 0x51ed270b);
    return () => (white() + 1) / 2;
  })();
  const burst = whiteNoise(seed ^ 0x2545f491);
  const bed = stereoNoise('pink', seed ^ 0x68e31da4);
  const between = (range: Between) => range[0] + (range[1] - range[0]) * random01();
  const logBetween = (range: Between) => range[0] * (range[1] / range[0]) ** random01();
  /** Samples to the next arrival of a Poisson process at `rate` per second. */
  const gap = (rate: number) => (-Math.log(1 - random01()) / Math.max(rate, 1e-6)) * sampleRate;

  const attackStepOf = (kind: DropKind) =>
    1 / Math.max(1, (kind.attackSeconds ?? ATTACK_SECONDS) * sampleRate);
  // Per-voice state, preallocated.
  const active = new Uint8Array(VOICES);
  const attackStep = new Float32Array(VOICES);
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
    attackStep[v] = attackStepOf(kind);
    rise[v] = 0;
    envelope[v] = 0;
    const life = between(kind.decay);
    // −60 dB over the event's life.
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
      phaseStep[v] = (2 * Math.PI * logBetween(kind.bubbleHz ?? DEFAULT_BUBBLE_HZ)) / sampleRate;
      const growth = between(kind.bubbleRise ?? DEFAULT_BUBBLE_RISE);
      phaseGrowth[v] = growth ** (1 / (life * sampleRate));
      amplitude[v] = (amplitude[v] ?? 0) * (kind.bubbleLevel ?? DEFAULT_BUBBLE_LEVEL);
    }
  }

  const kinds = spec.kinds;
  const glide = 1 - Math.exp(-1 / (spec.intensityGlideSeconds * sampleRate));
  let intensity = between(spec.intensity);
  let intensityTarget = intensity;
  let untilNewTarget = between(spec.intensityHoldSeconds) * sampleRate;
  const rateOf = (kind: DropKind) => kind.rate * intensity ** kind.intensityCurve;
  // Per kind: samples to the next arrival, and the run in progress.
  const until = new Float64Array(kinds.length);
  const runLeft = new Int32Array(kinds.length);
  const untilRun = new Float64Array(kinds.length);
  kinds.forEach((kind, k) => (until[k] = gap(rateOf(kind))));

  /** An arrival: the event, and perhaps the start of a run of more. */
  function arrive(kind: DropKind, k: number): void {
    trigger(kind);
    const { cluster } = kind;
    if (cluster && runLeft[k] === 0 && random01() < cluster.chance) {
      runLeft[k] = Math.round(between(cluster.count));
      untilRun[k] = between(cluster.gap) * sampleRate;
    }
  }

  const stream: StereoStream = {
    left: 0,
    right: 0,
    next() {
      if (--untilNewTarget <= 0) {
        intensityTarget = between(spec.intensity);
        untilNewTarget = between(spec.intensityHoldSeconds) * sampleRate;
      }
      intensity += (intensityTarget - intensity) * glide;
      for (let k = 0; k < kinds.length; k++) {
        const kind = kinds[k];
        if (!kind) continue;
        const due = (until[k] ?? 0) - 1;
        until[k] = due;
        if (due <= 0) {
          arrive(kind, k);
          until[k] = (until[k] ?? 0) + gap(rateOf(kind));
        }
        const remaining = runLeft[k] ?? 0;
        if (remaining > 0) {
          const next = (untilRun[k] ?? 0) - 1;
          untilRun[k] = next;
          if (next <= 0) {
            trigger(kind);
            runLeft[k] = remaining - 1;
            if (kind.cluster) untilRun[k] = between(kind.cluster.gap) * sampleRate;
          }
        }
      }

      let left = 0;
      let right = 0;
      if (spec.bedLevel > 0) {
        bed.next();
        const bedGain = spec.bedLevel * Math.sqrt(intensity);
        left = bed.left * bedGain;
        right = bed.right * bedGain;
      }
      for (let v = 0; v < VOICES; v++) {
        if (!active[v]) continue;
        // Attack: a straight rise to full; then the exponential decay.
        let r = rise[v] ?? 1;
        let env = envelope[v] ?? 0;
        if (r < 1) {
          r = Math.min(1, r + (attackStep[v] ?? 1));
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
      stream.left = left * spec.outputGain;
      stream.right = right * spec.outputGain;
    },
  };
  return stream;
}
