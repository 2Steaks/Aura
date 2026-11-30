/**
 * Wind (ADR 0021): moving air with gusts. Wind is never a steady noise: it is a slow, uneven
 * breath that rises into gusts and falls back, getting brighter and slightly hollower as it
 * rises (air moving faster past edges). One gust value drives everything, so body, howl and
 * air move as one wind rather than three noises.
 *
 *   brown noise → band-pass (body: 220 → 670 Hz as it gusts)          ─┐
 *   pink noise  → band-pass, Q 2.5 (howl: 380 → 940 Hz, only in gusts) ─┼─ summed → panner
 *   pink noise  → band 1.8–5 kHz (air: the rush at the top of a gust)  ─┘    (drifts with the
 *                                                                           gusts) → trim → envelope
 *
 * The gusts come from a seeded walk of breakpoints 1.5–4.5 s apart: a base level that drifts
 * every 8–20 s, and now and then a gust well above it. Each breakpoint is reached on an
 * exponential glide, so there are no corners. The howl is the only resonance in the Nature
 * bus, kept quiet and present only near the top of a gust, where real wind whistles.
 */
import { connectSummed } from '../mix.ts';
import { createNoiseSource } from '../noise/noise-source.ts';
import type { RandomSource } from '../random/random-source.ts';
import { glideTo, seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so wind at full weight sits at the same loudness as the other sources. */
const TRIM = 1.1;

const BREAKPOINT_SECONDS: readonly [number, number] = [1.5, 4.5];
const BASE: readonly [number, number] = [0.2, 0.55];
const BASE_HOLD_SECONDS: readonly [number, number] = [8, 20];
/** Chance that a breakpoint is a gust, and how far above the base it reaches. */
const GUST_CHANCE = 0.3;
const GUST_RISE: readonly [number, number] = [0.25, 0.45];
/** How far the wind moves across the stereo field, at most. */
const PAN_REACH = 0.35;

/** What each part does at gust value `g`, 0–1. */
const shape = {
  bodyGain: (g: number) => 0.3 + 0.7 * g,
  bodyHz: (g: number) => 220 * 2 ** (1.6 * g),
  howlGain: (g: number) => 0.14 * g * g,
  howlHz: (g: number) => 380 * 2 ** (1.3 * g),
  airGain: (g: number) => 0.3 * g ** 1.5,
};

interface Breakpoint {
  readonly at: number;
  readonly gust: number;
  readonly pan: number;
}

/** The gust walk: an endless sequence of breakpoints on a fixed timeline. */
function gustWalk(random: RandomSource, startAt: number): () => Breakpoint {
  let at = startAt;
  let base = random.range(BASE[0], BASE[1]);
  let baseUntil = startAt + random.range(BASE_HOLD_SECONDS[0], BASE_HOLD_SECONDS[1]);
  let pan = random.range(-PAN_REACH, PAN_REACH) / 2;
  return () => {
    at += random.range(BREAKPOINT_SECONDS[0], BREAKPOINT_SECONDS[1]);
    if (at >= baseUntil) {
      base = random.range(BASE[0], BASE[1]);
      baseUntil = at + random.range(BASE_HOLD_SECONDS[0], BASE_HOLD_SECONDS[1]);
    }
    const gusting = random.next() < GUST_CHANCE;
    const gust = Math.min(
      1,
      gusting ? base + random.range(GUST_RISE[0], GUST_RISE[1]) : base + random.range(-0.08, 0.08),
    );
    // Gusts arrive from somewhere: the image leans further in a gust.
    pan = Math.max(
      -PAN_REACH,
      Math.min(PAN_REACH, pan * 0.6 + random.range(-1, 1) * (gusting ? 0.25 : 0.1)),
    );
    return { at, gust: Math.max(0, gust), pan };
  };
}

export const buildWind: NatureSourceBuilder = (
  context,
  random,
  { startAt, envelope },
  worklets,
) => {
  const noise = createNoiseSource(
    context,
    [
      { colour: 'brown', seed: seedFrom(random) },
      { colour: 'pink', seed: seedFrom(random) },
    ],
    worklets,
  );
  const body = new BiquadFilterNode(context, { type: 'bandpass', Q: 0.7 });
  const bodyGain = new GainNode(context);
  const howl = new BiquadFilterNode(context, { type: 'bandpass', Q: 2.5 });
  const howlGain = new GainNode(context);
  const airHigh = new BiquadFilterNode(context, { type: 'highpass', frequency: 1800, Q: 0.6 });
  const airLow = new BiquadFilterNode(context, { type: 'lowpass', frequency: 5000, Q: 0.6 });
  const airGain = new GainNode(context);
  const panner = new StereoPannerNode(context);
  const trim = new GainNode(context, { gain: TRIM });

  noise.connectStream(0, body);
  body.connect(bodyGain);
  noise.connectStream(1, howl);
  howl.connect(howlGain);
  noise.connectStream(1, airHigh);
  airHigh.connect(airLow).connect(airGain);
  const summing = connectSummed(context, [bodyGain, howlGain, airGain], panner);
  panner.connect(trim).connect(envelope.node);

  const next = gustWalk(random, startAt);
  let previous = next();
  // The first breakpoint is where the wind already is when it fades in.
  const set = (param: AudioParam, value: number) => param.setValueAtTime(value, startAt);
  set(bodyGain.gain, shape.bodyGain(previous.gust));
  set(body.frequency, shape.bodyHz(previous.gust));
  set(howlGain.gain, shape.howlGain(previous.gust));
  set(howl.frequency, shape.howlHz(previous.gust));
  set(airGain.gain, shape.airGain(previous.gust));
  set(panner.pan, previous.pan);

  function schedule(until: number): void {
    while (previous.at < until) {
      const point = next();
      const from = previous.at;
      glideTo(bodyGain.gain, shape.bodyGain(point.gust), from, point.at);
      glideTo(body.frequency, shape.bodyHz(point.gust), from, point.at);
      glideTo(howlGain.gain, shape.howlGain(point.gust), from, point.at);
      glideTo(howl.frequency, shape.howlHz(point.gust), from, point.at);
      glideTo(airGain.gain, shape.airGain(point.gust), from, point.at);
      glideTo(panner.pan, point.pan, from, point.at);
      previous = point;
    }
  }

  return {
    sources: noise.sources,
    nodes: [
      ...noise.nodes,
      body,
      bodyGain,
      howl,
      howlGain,
      airHigh,
      airLow,
      airGain,
      ...summing,
      panner,
      trim,
    ],
    controls: { schedule },
  };
};
