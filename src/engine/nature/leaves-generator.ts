/**
 * Wind-blown leaves, sample by sample (ADR 0021): a canopy moving in gusts, and dry leaves
 * skittering along the ground. Shared by the nature AudioWorklet processor and its buffer
 * fallback. Pure, seeded and allocation-free per sample.
 *
 * Leaves were first built as a dense field of identical bright bursts over a noise bed, and by
 * ear that was static: a steady spectrum with nothing moving inside it. What makes leaves
 * leaves is texture at the scale of a clump, so the sound is made of clumps:
 *
 * - **Swishes**: a clump of leaves moving is a short gust of sound, a tenth of a second to a
 *   third, rising and falling smoothly, each with its own colour (a band of noise centred
 *   anywhere from 600 Hz to 2.6 kHz) and place, fluttering as the leaves flap (its level
 *   pulsing at 6–22 Hz). Swishes overlap more as the gust rises: a few in a lull, a rushing
 *   canopy at the top of a gust.
 * - **Ticks**: leaf touching leaf, a sparse sparkle of tiny crisp bursts, swelling with the gust.
 * - **Skitters**: in strong gusts, now and then a run of dry leaves scratching along the ground,
 *   swelling and fading over a second or so as it passes across the stereo field.
 *
 * One gust value, walking like the wind's (`wind.ts`), drives all three, so they move as one
 * place. A very quiet, dark bed of air keeps the lulls from falling to nothing.
 */
import { stereoNoise, whiteNoise } from '../noise/colours.ts';
import type { StereoStream } from './drop-field.ts';

type Between = readonly [number, number];

/** The gust walk, as in the wind. */
const BREAKPOINT_SECONDS: Between = [1.5, 4.5];
const BASE: Between = [0.2, 0.55];
const BASE_HOLD_SECONDS: Between = [8, 20];
const GUST_CHANCE = 0.3;
const GUST_RISE: Between = [0.25, 0.45];
const GUST_GLIDE_SECONDS = 0.9;

const SWISH = {
  /** Swishes a second: this many in a lull, plus this many × gust² at the top of a gust. */
  rate: 4,
  gustRate: 40,
  seconds: [0.1, 0.35] as Between,
  centreHz: [600, 2600] as Between,
  q: 1.2,
  amplitude: [0.04, 0.15] as Between,
  flutterHz: [6, 22] as Between,
  flutterDepth: [0.3, 0.7] as Between,
};
const SWISH_VOICES = 24;

const TICK = {
  /** Ticks a second at a full gust (× gust²). */
  rate: 300,
  amplitude: [0.003, 0.012] as Between,
  decay: [0.0005, 0.002] as Between,
  cutoffHz: [2500, 6000] as Between,
};
const SKITTER = {
  threshold: 0.5,
  /** Runs a second at a full gust above the threshold. */
  rate: 0.6,
  seconds: [0.3, 1.2] as Between,
  /** Scratches a second within a run. */
  scratches: [30, 80] as Between,
  amplitude: [0.01, 0.04] as Between,
  decay: [0.002, 0.006] as Between,
  cutoffHz: [1500, 4500] as Between,
};
const BURST_VOICES = 48;
const ATTACK_SECONDS = 0.0005;
const BED_LEVEL = 0.07;
/** The bed is darkened: a one-pole low-pass at this frequency. */
const BED_HZ = 1200;
const OUTPUT_GAIN = 1.4;

export function leavesStream(seed: number, sampleRate: number): StereoStream {
  const random01 = (() => {
    const white = whiteNoise(seed ^ 0x6a09e667);
    return () => (white() + 1) / 2;
  })();
  const noise = whiteNoise(seed ^ 0xbb67ae85);
  const bed = stereoNoise('pink', seed ^ 0x3c6ef372);
  const between = (range: Between) => range[0] + (range[1] - range[0]) * random01();
  const logBetween = (range: Between) => range[0] * (range[1] / range[0]) ** random01();
  const gap = (rate: number) => (-Math.log(1 - random01()) / Math.max(rate, 1e-6)) * sampleRate;
  const panOf = (spread: number) => ((1 + (random01() * 2 - 1) * spread) * Math.PI) / 4;

  // The gust.
  let base = between(BASE);
  let untilBase = between(BASE_HOLD_SECONDS) * sampleRate;
  let gust = base;
  let gustTarget = base;
  let untilBreakpoint = between(BREAKPOINT_SECONDS) * sampleRate;
  const gustGlide = 1 - Math.exp(-1 / (GUST_GLIDE_SECONDS * sampleRate));

  // Swishes: a band of noise (a state-variable filter) under a smooth, fluttering envelope.
  const swishActive = new Uint8Array(SWISH_VOICES);
  const swishAt = new Int32Array(SWISH_VOICES);
  const swishLength = new Int32Array(SWISH_VOICES);
  const swishAmplitude = new Float32Array(SWISH_VOICES);
  const swishLeft = new Float32Array(SWISH_VOICES);
  const swishRight = new Float32Array(SWISH_VOICES);
  const svfF = new Float32Array(SWISH_VOICES);
  const svfLow = new Float32Array(SWISH_VOICES);
  const svfBand = new Float32Array(SWISH_VOICES);
  const flutterPhase = new Float32Array(SWISH_VOICES);
  const flutterStep = new Float32Array(SWISH_VOICES);
  const flutterDepth = new Float32Array(SWISH_VOICES);
  const damping = 1 / SWISH.q;
  let untilSwish = gap(SWISH.rate + SWISH.gustRate * gust * gust);

  function swish(): void {
    let v = 0;
    while (v < SWISH_VOICES && swishActive[v]) v++;
    if (v === SWISH_VOICES) return;
    swishActive[v] = 1;
    swishAt[v] = 0;
    swishLength[v] = Math.max(1, Math.round(between(SWISH.seconds) * sampleRate));
    // Louder in a gust, as more of the tree moves.
    swishAmplitude[v] = logBetween(SWISH.amplitude) * (0.4 + 0.6 * gust);
    const pan = panOf(0.9);
    swishLeft[v] = Math.cos(pan);
    swishRight[v] = Math.sin(pan);
    svfF[v] = 2 * Math.sin((Math.PI * logBetween(SWISH.centreHz)) / sampleRate);
    svfLow[v] = 0;
    svfBand[v] = 0;
    flutterPhase[v] = random01() * 2 * Math.PI;
    flutterStep[v] = (2 * Math.PI * between(SWISH.flutterHz)) / sampleRate;
    flutterDepth[v] = between(SWISH.flutterDepth);
  }

  // Ticks and skitter scratches: short bursts through their own low-pass.
  const active = new Uint8Array(BURST_VOICES);
  const rise = new Float32Array(BURST_VOICES);
  const envelope = new Float32Array(BURST_VOICES);
  const decay = new Float32Array(BURST_VOICES);
  const amplitude = new Float32Array(BURST_VOICES);
  const panLeft = new Float32Array(BURST_VOICES);
  const panRight = new Float32Array(BURST_VOICES);
  const lowpass = new Float32Array(BURST_VOICES);
  const lowpassState = new Float32Array(BURST_VOICES);
  const attackStep = 1 / Math.max(1, ATTACK_SECONDS * sampleRate);

  function burst(level: number, decaySeconds: Between, cutoffHz: Between, pan: number): void {
    let v = 0;
    while (v < BURST_VOICES && active[v]) v++;
    if (v === BURST_VOICES) return;
    active[v] = 1;
    rise[v] = 0;
    envelope[v] = 0;
    decay[v] = Math.exp(Math.log(0.001) / (between(decaySeconds) * sampleRate));
    amplitude[v] = level;
    panLeft[v] = Math.cos(pan);
    panRight[v] = Math.sin(pan);
    lowpass[v] = 1 - Math.exp((-2 * Math.PI * logBetween(cutoffHz)) / sampleRate);
    lowpassState[v] = 0;
  }
  let untilTick = gap(TICK.rate * gust * gust);

  // One skitter at a time: its length, where it is, its pace and the path it takes.
  let skitterLeft = 0;
  let skitterLength = 1;
  let skitterRate = 1;
  let untilScratch = 0;
  let skitterFrom = 0;
  let skitterTo = 0;
  let untilSkitterCheck = sampleRate / 10;

  let bedLeft = 0;
  let bedRight = 0;
  const bedGlide = 1 - Math.exp((-2 * Math.PI * BED_HZ) / sampleRate);

  const stream: StereoStream = {
    left: 0,
    right: 0,
    next() {
      // The gust walks to a new breakpoint every few seconds, gliding there.
      if (--untilBase <= 0) {
        base = between(BASE);
        untilBase = between(BASE_HOLD_SECONDS) * sampleRate;
      }
      if (--untilBreakpoint <= 0) {
        const gusting = random01() < GUST_CHANCE;
        gustTarget = Math.max(
          0,
          Math.min(1, base + (gusting ? between(GUST_RISE) : between([-0.08, 0.08]))),
        );
        untilBreakpoint = between(BREAKPOINT_SECONDS) * sampleRate;
      }
      gust += (gustTarget - gust) * gustGlide;

      if (--untilSwish <= 0) {
        swish();
        untilSwish += gap(SWISH.rate + SWISH.gustRate * gust * gust);
      }
      if (--untilTick <= 0) {
        burst(logBetween(TICK.amplitude), TICK.decay, TICK.cutoffHz, panOf(1));
        untilTick += gap(TICK.rate * gust * gust);
      }
      // Skitters: checked ten times a second, only in strong gusts and one at a time.
      if (--untilSkitterCheck <= 0) {
        untilSkitterCheck = sampleRate / 10;
        const over = (gust - SKITTER.threshold) / (1 - SKITTER.threshold);
        if (skitterLeft <= 0 && over > 0 && random01() < (SKITTER.rate * over) / 10) {
          skitterLength = Math.max(1, Math.round(between(SKITTER.seconds) * sampleRate));
          skitterLeft = skitterLength;
          skitterRate = between(SKITTER.scratches);
          untilScratch = 0;
          skitterFrom = random01() * 2 - 1;
          skitterTo = Math.max(-1, Math.min(1, skitterFrom + (random01() * 2 - 1) * 0.8));
        }
      }
      if (skitterLeft > 0) {
        const t = 1 - skitterLeft / skitterLength;
        if (--untilScratch <= 0) {
          // It swells as it nears and fades as it passes, crossing the field as it goes.
          const swell = Math.sin(Math.PI * t);
          const where = skitterFrom + (skitterTo - skitterFrom) * t;
          burst(
            logBetween(SKITTER.amplitude) * swell,
            SKITTER.decay,
            SKITTER.cutoffHz,
            ((1 + 0.85 * where) * Math.PI) / 4,
          );
          untilScratch = gap(skitterRate);
        }
        skitterLeft--;
      }

      bed.next();
      const bedGain = BED_LEVEL * (0.3 + gust);
      bedLeft += bedGlide * (bed.left - bedLeft);
      bedRight += bedGlide * (bed.right - bedRight);
      let left = bedLeft * bedGain;
      let right = bedRight * bedGain;

      for (let v = 0; v < SWISH_VOICES; v++) {
        if (!swishActive[v]) continue;
        const length = swishLength[v] ?? 1;
        const at = swishAt[v] ?? 0;
        const t = at / length;
        // Hann: a smooth rise and fall with no step at either end.
        const shape = Math.sin(Math.PI * t);
        const phase = (flutterPhase[v] ?? 0) + (flutterStep[v] ?? 0);
        flutterPhase[v] = phase;
        const depth = flutterDepth[v] ?? 0;
        const flutter = 1 - depth + depth * (0.5 + 0.5 * Math.sin(phase));
        // Chamberlin state-variable filter: the band output.
        const f = svfF[v] ?? 0;
        const low = (svfLow[v] ?? 0) + f * (svfBand[v] ?? 0);
        const high = noise() - low - damping * (svfBand[v] ?? 0);
        const band = (svfBand[v] ?? 0) + f * high;
        svfLow[v] = low;
        svfBand[v] = band;
        const out = band * shape * shape * flutter * (swishAmplitude[v] ?? 0);
        left += out * (swishLeft[v] ?? 0);
        right += out * (swishRight[v] ?? 0);
        if (at + 1 >= length) swishActive[v] = 0;
        else swishAt[v] = at + 1;
      }

      for (let v = 0; v < BURST_VOICES; v++) {
        if (!active[v]) continue;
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
        const state =
          (lowpassState[v] ?? 0) + (lowpass[v] ?? 0) * (noise() - (lowpassState[v] ?? 0));
        lowpassState[v] = state;
        const out = state * env * (amplitude[v] ?? 0);
        left += out * (panLeft[v] ?? 0);
        right += out * (panRight[v] ?? 0);
        if (r >= 1 && env < 0.001) active[v] = 0;
      }

      stream.left = left * OUTPUT_GAIN;
      stream.right = right * OUTPUT_GAIN;
    },
  };
  return stream;
}
