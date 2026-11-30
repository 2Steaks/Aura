/**
 * Ocean waves (ADR 0021): surf on a shore. Each wave is scheduled as one gesture: a swell that
 * builds for a few seconds, a break (a surge of low body and a burst of bright foam), then a
 * long wash as the foam fizzes and recedes and the brightness drains away. Waves come every
 * 6.5–12 s, unevenly, and now and then in a set of two or three bigger ones, as real surf does.
 * Each breaks somewhere different along the beach and runs a little sideways as it washes.
 *
 *   per voice (three, taking waves in turn so a wash never fights the next swell):
 *     brown noise → low-pass (body: 300 → 1.4 kHz at the break) → body gain ─┐
 *     pink noise  → high-pass 500 Hz → low-pass (foam: 4.4 kHz → 1 kHz) → foam gain ─┴→ panner
 *   brown noise → low-pass 350 Hz → bed gain (the far surf, lifting after each break)
 *   all summed → trim → Bloom envelope
 *
 * Every voice has its own noise streams: two waves overlapping on one shared stream would be
 * correlated and comb against each other. Every change is an exponential glide, so the swell
 * and wash have no corners; only the break is quick (about a quarter of a second), as it is.
 */
import { connectSummed } from '../mix.ts';
import { createNoiseSource, type NoiseStreamSpec } from '../noise/noise-source.ts';
import type { RandomSource } from '../random/random-source.ts';
import { seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so waves at full weight sit at the same loudness as the other sources. */
const TRIM = 1.23;

const VOICES = 3;
const PERIOD_SECONDS: readonly [number, number] = [6.5, 12];
const SWELL_SECONDS: readonly [number, number] = [2.5, 4.5];
const WASH_SECONDS: readonly [number, number] = [4.5, 7.5];
const SIZE: readonly [number, number] = [0.5, 0.85];
/** A set: every 5–9 waves, two or three bigger ones. */
const WAVES_BETWEEN_SETS: readonly [number, number] = [5, 9];
const SET_SIZE_BOOST = 1.2;
/** Where along the beach a wave breaks, and how far it runs while washing. */
const PAN_REACH = 0.6;
const PAN_RUN = 0.25;
/** The far surf: its resting level and how far a break lifts it. */
const BED_REST = 0.18;
const BED_LIFT = 0.16;

interface Wave {
  readonly at: number;
  readonly size: number;
  readonly swell: number;
  readonly wash: number;
  readonly pan: number;
  readonly run: number;
}

function waveTrain(random: RandomSource, startAt: number): () => Wave {
  // The first wave breaks soon after the fade-in begins, so the sea is heard at once.
  let at = startAt - random.range(1, SWELL_SECONDS[0]);
  let untilSet = Math.round(random.range(WAVES_BETWEEN_SETS[0], WAVES_BETWEEN_SETS[1]));
  let setLeft = 0;
  return () => {
    const wave = {
      at,
      size: Math.min(1, random.range(SIZE[0], SIZE[1]) * (setLeft > 0 ? SET_SIZE_BOOST : 1)),
      swell: random.range(SWELL_SECONDS[0], SWELL_SECONDS[1]),
      wash: random.range(WASH_SECONDS[0], WASH_SECONDS[1]),
      pan: random.range(-PAN_REACH, PAN_REACH),
      run: random.range(-PAN_RUN, PAN_RUN),
    };
    if (setLeft > 0) setLeft--;
    else if (--untilSet <= 0) {
      setLeft = random.next() < 0.5 ? 2 : 3;
      untilSet = Math.round(random.range(WAVES_BETWEEN_SETS[0], WAVES_BETWEEN_SETS[1]));
    }
    at += random.range(PERIOD_SECONDS[0], PERIOD_SECONDS[1]);
    return wave;
  };
}

interface Voice {
  readonly bodyFilter: BiquadFilterNode;
  readonly bodyGain: GainNode;
  readonly foamFilter: BiquadFilterNode;
  readonly foamGain: GainNode;
  readonly panner: StereoPannerNode;
}

export const buildWaves: NatureSourceBuilder = (
  context,
  random,
  { startAt, envelope },
  worklets,
) => {
  const streams: NoiseStreamSpec[] = [{ colour: 'brown', seed: seedFrom(random) }];
  for (let v = 0; v < VOICES; v++) {
    streams.push({ colour: 'brown', seed: seedFrom(random) });
    streams.push({ colour: 'pink', seed: seedFrom(random) });
  }
  const noise = createNoiseSource(context, streams, worklets);
  const nodes: AudioNode[] = [...noise.nodes];
  const keep = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };

  const bedFilter = keep(new BiquadFilterNode(context, { type: 'lowpass', frequency: 350 }));
  const bedGain = keep(new GainNode(context, { gain: 0 }));
  noise.connectStream(0, bedFilter);
  bedFilter.connect(bedGain);
  bedGain.gain.setValueAtTime(BED_REST, startAt);

  const voices: Voice[] = [];
  for (let v = 0; v < VOICES; v++) {
    const bodyFilter = keep(new BiquadFilterNode(context, { type: 'lowpass', frequency: 300 }));
    const bodyGain = keep(new GainNode(context, { gain: 0 }));
    const foamHigh = keep(new BiquadFilterNode(context, { type: 'highpass', frequency: 500 }));
    const foamFilter = keep(new BiquadFilterNode(context, { type: 'lowpass', frequency: 1000 }));
    const foamGain = keep(new GainNode(context, { gain: 0 }));
    const panner = keep(new StereoPannerNode(context));
    noise.connectStream(1 + 2 * v, bodyFilter);
    bodyFilter.connect(bodyGain);
    noise.connectStream(2 + 2 * v, foamHigh);
    foamHigh.connect(foamFilter).connect(foamGain);
    nodes.push(...connectSummed(context, [bodyGain, foamGain], panner));
    voices.push({ bodyFilter, bodyGain, foamFilter, foamGain, panner });
  }

  const trim = keep(new GainNode(context, { gain: TRIM }));
  nodes.push(...connectSummed(context, [bedGain, ...voices.map(({ panner }) => panner)], trim));
  trim.connect(envelope.node);

  /** Schedule one wave on a voice: its whole gesture, from swell to the end of the wash. */
  function play(voice: Voice, wave: Wave): void {
    const { at, size, swell, wash } = wave;
    const breakAt = at + swell;
    const t = (param: AudioParam, value: number, from: number, timeConstant: number) =>
      param.setTargetAtTime(value, Math.max(from, startAt), timeConstant);
    // Where it breaks, set while the voice is silent, then the sideways run of the wash.
    t(voice.panner.pan, wave.pan, at, 0.05);
    t(
      voice.panner.pan,
      Math.max(-1, Math.min(1, wave.pan + wave.run)),
      at + 0.3,
      (swell + wash) / 3,
    );
    // Body: the swell builds, surges at the break, then recedes.
    t(voice.bodyGain.gain, 0.35 * size, at, swell / 2.5);
    t(voice.bodyFilter.frequency, 300 + 300 * size, at, swell / 2.5);
    t(voice.bodyGain.gain, size, breakAt - 0.3, 0.25);
    t(voice.bodyFilter.frequency, 900 + 500 * size, breakAt - 0.3, 0.3);
    t(voice.bodyGain.gain, 0, breakAt + 0.5, wash / 3);
    t(voice.bodyFilter.frequency, 280, breakAt + 0.5, wash / 2.5);
    // Foam: a bright burst at the break, a fizzing plateau, then it drains away.
    t(voice.foamGain.gain, 0.8 * size, breakAt - 0.15, 0.12);
    t(voice.foamFilter.frequency, 2800 + 1600 * size, breakAt - 0.15, 0.15);
    t(voice.foamGain.gain, 0.3 * size, breakAt + 0.4, wash / 5);
    t(voice.foamFilter.frequency, 1000, breakAt + 0.4, wash / 2.5);
    t(voice.foamGain.gain, 0, breakAt + wash * 0.45, wash / 4);
    // The far surf lifts after the break and settles again.
    t(bedGain.gain, BED_REST + BED_LIFT * size, breakAt, 1.5);
    t(bedGain.gain, BED_REST, breakAt + 2, wash / 2);
  }

  const next = waveTrain(random, startAt);
  let wave = next();
  let voice = 0;
  function schedule(until: number): void {
    while (wave.at < until) {
      const each = voices[voice];
      if (each) play(each, wave);
      voice = (voice + 1) % VOICES;
      wave = next();
    }
  }

  return { sources: noise.sources, nodes, controls: { schedule } };
};
