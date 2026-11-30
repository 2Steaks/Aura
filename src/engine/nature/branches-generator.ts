/**
 * Forest branches, sample by sample (ADR 0019): trees moving in the wind. Shared by the nature
 * AudioWorklet processor and its buffer fallback. Pure, seeded and allocation-free per sample.
 *
 * One gust value, walking like the wind's (`wind.ts`), drives everything, so the parts move as
 * one tree:
 *
 * - **Rustle**: leaves are thousands of tiny clicks, so this is a field of short, bright noise
 *   bursts whose number swells steeply with the gust (rate × gust²): a hush in the lulls, a
 *   wash as a gust goes through the canopy.
 * - **Creaks**: wood bending is stick-slip friction, a run of tiny slips that each kick the
 *   branch's resonance. Here, a train of impulses whose rate glides up or down (the bend
 *   tightening or easing) rings two resonances a little over two times apart. Creaks come only
 *   in stronger gusts, a few seconds apart at most.
 * - **Knocks**: now and then a branch strikes another: one impulse into a hollow resonance.
 * - **Air**: a quiet bed of pink noise that rises with the gust.
 *
 * Every burst rises over half a millisecond and every resonance is struck by a single sample
 * into a narrow band, so nothing steps or clicks.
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

const RUSTLE = {
  /** Bursts a second at a full gust. */
  rate: 1800,
  amplitude: [0.004, 0.02] as Between,
  decay: [0.001, 0.004] as Between,
  cutoffHz: [2000, 7000] as Between,
};
const RUSTLE_VOICES = 64;
const ATTACK_SECONDS = 0.0005;

const CREAK = {
  /** Gust needed before a creak may come, and creaks a second at a full gust above it. */
  threshold: 0.45,
  rate: 0.25,
  seconds: [0.4, 1.6] as Between,
  slipHz: [30, 90] as Between,
  /** The slip rate at the end, as a share of the start (the bend tightening or easing). */
  glide: [0.6, 1.6] as Between,
  resonanceHz: [180, 520] as Between,
  q: 18,
  /** The second resonance: how far above the first, its Q and level. */
  overtone: 2.4,
  overtoneQ: 12,
  overtoneLevel: 0.4,
  level: [0.5, 1] as Between,
};
const KNOCK = { rate: 0.06, resonanceHz: [220, 480] as Between, q: 8, level: [0.4, 1] as Between };
const AIR_LEVEL = 0.35;
const OUTPUT_GAIN = 1.2;

/** A two-pole band-pass (RBJ, constant 0 dB peak gain): its coefficients and state. */
interface Resonator {
  b0: number;
  a1: number;
  a2: number;
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

function resonator(): Resonator {
  return { b0: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0 };
}

function tune(r: Resonator, hz: number, q: number, sampleRate: number): void {
  const w = (2 * Math.PI * hz) / sampleRate;
  const alpha = Math.sin(w) / (2 * q);
  const a0 = 1 + alpha;
  r.b0 = alpha / a0;
  r.a1 = (-2 * Math.cos(w)) / a0;
  r.a2 = (1 - alpha) / a0;
}

function ring(r: Resonator, x: number): number {
  const y = r.b0 * x - r.b0 * r.x2 - r.a1 * r.y1 - r.a2 * r.y2;
  r.x2 = r.x1;
  r.x1 = x;
  r.y2 = r.y1;
  r.y1 = Math.abs(y) < 1e-20 ? 0 : y;
  return y;
}

export function branchesStream(seed: number, sampleRate: number): StereoStream {
  const random01 = (() => {
    const white = whiteNoise(seed ^ 0x6a09e667);
    return () => (white() + 1) / 2;
  })();
  const burst = whiteNoise(seed ^ 0xbb67ae85);
  const air = stereoNoise('pink', seed ^ 0x3c6ef372);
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

  // Rustle voices.
  const active = new Uint8Array(RUSTLE_VOICES);
  const rise = new Float32Array(RUSTLE_VOICES);
  const envelope = new Float32Array(RUSTLE_VOICES);
  const decay = new Float32Array(RUSTLE_VOICES);
  const amplitude = new Float32Array(RUSTLE_VOICES);
  const panLeft = new Float32Array(RUSTLE_VOICES);
  const panRight = new Float32Array(RUSTLE_VOICES);
  const lowpass = new Float32Array(RUSTLE_VOICES);
  const lowpassState = new Float32Array(RUSTLE_VOICES);
  const attackStep = 1 / Math.max(1, ATTACK_SECONDS * sampleRate);
  let untilRustle = gap(RUSTLE.rate * gust * gust);

  // One creak at a time, and one knock.
  const creakBody = resonator();
  const creakOvertone = resonator();
  let creakLeft = 0;
  let creakLength = 1;
  let creakAt = 0;
  let creakLevel = 0;
  let slipFrom = 0;
  let slipTo = 0;
  let untilSlip = 0;
  let creakPanLeft = 0;
  let creakPanRight = 0;
  let untilCreakCheck = sampleRate / 10;
  const knockBody = resonator();
  let knockPanLeft = 0;
  let knockPanRight = 0;
  let untilKnock = gap(KNOCK.rate * gust);

  function rustle(): void {
    let v = 0;
    while (v < RUSTLE_VOICES && active[v]) v++;
    if (v === RUSTLE_VOICES) return;
    active[v] = 1;
    rise[v] = 0;
    envelope[v] = 0;
    decay[v] = Math.exp(Math.log(0.001) / (between(RUSTLE.decay) * sampleRate));
    amplitude[v] = logBetween(RUSTLE.amplitude);
    const pan = panOf(1);
    panLeft[v] = Math.cos(pan);
    panRight[v] = Math.sin(pan);
    lowpass[v] = 1 - Math.exp((-2 * Math.PI * logBetween(RUSTLE.cutoffHz)) / sampleRate);
    lowpassState[v] = 0;
  }

  function creak(): void {
    const hz = logBetween(CREAK.resonanceHz);
    tune(creakBody, hz, CREAK.q, sampleRate);
    tune(creakOvertone, hz * CREAK.overtone, CREAK.overtoneQ, sampleRate);
    creakLength = Math.round(between(CREAK.seconds) * sampleRate);
    creakLeft = creakLength;
    creakAt = 0;
    creakLevel = between(CREAK.level);
    slipFrom = logBetween(CREAK.slipHz);
    slipTo = slipFrom * between(CREAK.glide);
    untilSlip = 0;
    const pan = panOf(0.8);
    creakPanLeft = Math.cos(pan);
    creakPanRight = Math.sin(pan);
  }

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

      if (--untilRustle <= 0) {
        rustle();
        untilRustle += gap(RUSTLE.rate * gust * gust);
      }
      // Creaks: checked ten times a second, only in strong gusts and one at a time.
      if (--untilCreakCheck <= 0) {
        untilCreakCheck = sampleRate / 10;
        const over = (gust - CREAK.threshold) / (1 - CREAK.threshold);
        if (creakLeft <= 0 && over > 0 && random01() < (CREAK.rate * over) / 10) creak();
      }
      let knock = 0;
      if (--untilKnock <= 0) {
        const pan = panOf(0.9);
        knockPanLeft = Math.cos(pan);
        knockPanRight = Math.sin(pan);
        tune(knockBody, logBetween(KNOCK.resonanceHz), KNOCK.q, sampleRate);
        knock = between(KNOCK.level) * 25;
        untilKnock = gap(KNOCK.rate * Math.max(0.2, gust));
      }

      air.next();
      const airGain = AIR_LEVEL * (0.25 + gust);
      let left = air.left * airGain;
      let right = air.right * airGain;

      for (let v = 0; v < RUSTLE_VOICES; v++) {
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
          (lowpassState[v] ?? 0) + (lowpass[v] ?? 0) * (burst() - (lowpassState[v] ?? 0));
        lowpassState[v] = state;
        const out = state * env * (amplitude[v] ?? 0);
        left += out * (panLeft[v] ?? 0);
        right += out * (panRight[v] ?? 0);
        if (r >= 1 && env < 0.001) active[v] = 0;
      }

      // The creak: slips at a gliding rate, each a little uneven, under a smooth swell.
      let excitation = 0;
      if (creakLeft > 0) {
        const t = creakAt / creakLength;
        if (--untilSlip <= 0) {
          const swell = Math.sin(Math.PI * t);
          excitation = creakLevel * swell * swell * (0.6 + 0.8 * random01()) * 30;
          const hz = slipFrom * (slipTo / slipFrom) ** t;
          untilSlip = (sampleRate / hz) * (0.9 + 0.2 * random01());
        }
        creakAt++;
        creakLeft--;
      }
      const creakOut =
        ring(creakBody, excitation) + CREAK.overtoneLevel * ring(creakOvertone, excitation);
      const knockOut = ring(knockBody, knock);
      left += creakOut * creakPanLeft + knockOut * knockPanLeft;
      right += creakOut * creakPanRight + knockOut * knockPanRight;

      stream.left = left * OUTPUT_GAIN;
      stream.right = right * OUTPUT_GAIN;
    },
  };
  return stream;
}
