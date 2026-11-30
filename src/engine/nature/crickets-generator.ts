/**
 * Night crickets, sample by sample (ADR 0019): a field of individual insects, each singing its
 * own song at its own pitch and pace from its own place in the dark. Shared by the nature
 * AudioWorklet processor and its buffer fallback. Pure, seeded and allocation-free per sample.
 *
 * A cricket's song is a near-pure tone switched on and off: each pulse is one closing stroke of
 * the wings. Two kinds sing here:
 *
 * - **Chirpers** (field crickets): two to five pulses close together make a chirp, and chirps
 *   repeat every half second to a second and a bit, each a little early or late.
 * - **Trillers** (tree crickets): pulses run on evenly for seconds at a time, then stop.
 *
 * A few sing near (louder, placed), many far (quiet, everywhere), so the near ones are
 * individuals and the far ones a shimmering bed. Each sings for a while and rests, so the
 * chorus never settles into one pattern. Pitches stay between 2.6 and 4.4 kHz, the lower end
 * of real cricket song, so the sound is never piercing; every pulse has a raised-cosine
 * envelope, so none clicks. A faint bed of pink noise is the night air between the songs.
 */
import { stereoNoise, whiteNoise } from '../noise/colours.ts';
import type { StereoStream } from './drop-field.ts';

type Between = readonly [number, number];

interface Population {
  readonly count: number;
  readonly carrierHz: Between;
  readonly amplitude: Between;
  /** How far across the stereo field they may sit (0 centre, 1 the edges). */
  readonly spread: number;
}

const NEAR: Population = {
  count: 5,
  carrierHz: [2700, 4200],
  amplitude: [0.05, 0.12],
  spread: 0.8,
};
const FAR: Population = {
  count: 12,
  carrierHz: [2600, 4400],
  amplitude: [0.008, 0.025],
  spread: 1,
};
const TRILLER_SHARE = 0.3;

const CHIRP = {
  pulses: [2, 5] as Between,
  pulseSeconds: [0.012, 0.022] as Between,
  pulseIntervalSeconds: [0.028, 0.04] as Between,
  periodSeconds: [0.45, 1.3] as Between,
  /** Each chirp comes up to this share early or late. */
  jitter: 0.06,
};
const TRILL = {
  pulseSeconds: [0.008, 0.012] as Between,
  pulseIntervalSeconds: [0.02, 0.026] as Between,
  burstSeconds: [2, 8] as Between,
  gapSeconds: [0.5, 3] as Between,
};
/** Each cricket sings for a stretch, then rests. */
const SINGS_SECONDS: Between = [8, 40];
const RESTS_SECONDS: Between = [2, 12];
/** A pulse's pitch falls this share over its length, as the wing stroke slows. */
const PULSE_FALL = 0.03;
const BED_LEVEL = 0.12;
const OUTPUT_GAIN = 1.3;

export function cricketsStream(seed: number, sampleRate: number): StereoStream {
  const random01 = (() => {
    const white = whiteNoise(seed ^ 0x3c6ef372);
    return () => (white() + 1) / 2;
  })();
  const bed = stereoNoise('pink', seed ^ 0x1b873593);
  const between = (range: Between) => range[0] + (range[1] - range[0]) * random01();
  const logBetween = (range: Between) => range[0] * (range[1] / range[0]) ** random01();
  const samples = (seconds: number) => Math.max(1, Math.round(seconds * sampleRate));

  const total = NEAR.count + FAR.count;
  // Per cricket: who it is…
  const trills = new Uint8Array(total);
  const carrier = new Float32Array(total);
  const amplitude = new Float32Array(total);
  const panLeft = new Float32Array(total);
  const panRight = new Float32Array(total);
  const pulsesPerChirp = new Int32Array(total);
  const pulseLength = new Int32Array(total);
  const pulseInterval = new Int32Array(total);
  const period = new Float32Array(total);
  // …and where it is in its song.
  const singing = new Uint8Array(total);
  const untilToggle = new Float64Array(total);
  const untilGroup = new Float64Array(total);
  const pulsesLeft = new Int32Array(total);
  const untilPulse = new Float64Array(total);
  const pulseAt = new Int32Array(total);
  const phase = new Float64Array(total);
  const step = new Float64Array(total);

  for (let i = 0; i < total; i++) {
    const population = i < NEAR.count ? NEAR : FAR;
    const trill = random01() < TRILLER_SHARE;
    trills[i] = trill ? 1 : 0;
    carrier[i] = logBetween(population.carrierHz);
    amplitude[i] = logBetween(population.amplitude) * (trill ? 0.7 : 1);
    const pan = ((1 + (random01() * 2 - 1) * population.spread) * Math.PI) / 4;
    panLeft[i] = Math.cos(pan);
    panRight[i] = Math.sin(pan);
    pulsesPerChirp[i] = Math.round(between(CHIRP.pulses));
    pulseLength[i] = samples(between(trill ? TRILL.pulseSeconds : CHIRP.pulseSeconds));
    pulseInterval[i] = samples(
      between(trill ? TRILL.pulseIntervalSeconds : CHIRP.pulseIntervalSeconds),
    );
    period[i] = between(CHIRP.periodSeconds);
    // Some start mid-song, some mid-rest, so the chorus doesn't begin in unison.
    singing[i] = random01() < 0.7 ? 1 : 0;
    untilToggle[i] = samples(between(singing[i] ? SINGS_SECONDS : RESTS_SECONDS));
    untilGroup[i] = samples(random01() * (period[i] ?? 1));
    pulseAt[i] = -1;
  }

  /** Start a chirp (or a trill burst): a group of pulses, the first now. */
  function startGroup(i: number): void {
    if (trills[i]) {
      pulsesLeft[i] = Math.max(
        1,
        Math.round((between(TRILL.burstSeconds) * sampleRate) / (pulseInterval[i] ?? 1)),
      );
      untilGroup[i] =
        (pulsesLeft[i] ?? 0) * (pulseInterval[i] ?? 0) + samples(between(TRILL.gapSeconds));
    } else {
      pulsesLeft[i] = pulsesPerChirp[i] ?? 3;
      untilGroup[i] = samples((period[i] ?? 1) * (1 + (random01() * 2 - 1) * CHIRP.jitter));
    }
    untilPulse[i] = 0;
  }

  const stream: StereoStream = {
    left: 0,
    right: 0,
    next() {
      bed.next();
      let left = bed.left * BED_LEVEL;
      let right = bed.right * BED_LEVEL;
      for (let i = 0; i < total; i++) {
        const toggle = (untilToggle[i] ?? 0) - 1;
        untilToggle[i] = toggle;
        if (toggle <= 0) {
          singing[i] = singing[i] ? 0 : 1;
          untilToggle[i] = samples(between(singing[i] ? SINGS_SECONDS : RESTS_SECONDS));
        }
        // A group starts only while singing; a pulse under way always finishes.
        const group = (untilGroup[i] ?? 0) - 1;
        untilGroup[i] = group;
        if (group <= 0) {
          if (singing[i]) startGroup(i);
          else untilGroup[i] = samples(period[i] ?? 1);
        }
        if ((pulsesLeft[i] ?? 0) > 0) {
          const next = (untilPulse[i] ?? 0) - 1;
          untilPulse[i] = next;
          if (next <= 0 && (pulseAt[i] ?? -1) < 0) {
            pulseAt[i] = 0;
            phase[i] = 0;
            // A touch of pitch wander from pulse to pulse.
            step[i] =
              (2 * Math.PI * (carrier[i] ?? 3000) * (1 + (random01() - 0.5) * 0.01)) / sampleRate;
            pulsesLeft[i] = (pulsesLeft[i] ?? 1) - 1;
            untilPulse[i] = pulseInterval[i] ?? 1;
          }
        }
        const at = pulseAt[i] ?? -1;
        if (at < 0) continue;
        const length = pulseLength[i] ?? 1;
        const t = at / length;
        // Raised cosine: smooth on and off.
        const envelope = 0.5 - 0.5 * Math.cos(2 * Math.PI * t);
        const p = (phase[i] ?? 0) + (step[i] ?? 0) * (1 - PULSE_FALL * t);
        phase[i] = p;
        const out = Math.sin(p) * envelope * (amplitude[i] ?? 0);
        left += out * (panLeft[i] ?? 0);
        right += out * (panRight[i] ?? 0);
        pulseAt[i] = at + 1 >= length ? -1 : at + 1;
      }
      stream.left = left * OUTPUT_GAIN;
      stream.right = right * OUTPUT_GAIN;
    },
  };
  return stream;
}
