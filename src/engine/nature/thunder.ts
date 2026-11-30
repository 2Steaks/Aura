/**
 * Distant thunder (ADR 0021): a storm some way off. Every 20–55 s a roll of thunder: no crack
 * (it is too far for one), only a rumble that swells in a few uneven surges, as the sound of
 * one strike arrives along different paths, then grumbles away over several seconds as its
 * low end lingers. Each roll comes from somewhere different and drifts a little. Between them
 * the far storm is a faint low murmur, so the sound never drops to nothing.
 *
 *   per voice (two, taking rolls in turn):
 *     brown noise → low-pass (90 Hz → up to 380 Hz in a surge) → gain (the surges) → panner ─┐
 *   brown noise → low-pass 150 Hz → bed gain (the far storm, slowly wandering)                ─┴→ summed
 *   → trim → Bloom envelope
 *
 * A farther roll is quieter, darker and slower to swell. The first comes a few seconds after
 * the source starts, so choosing thunder is answered soon.
 */
import { connectSummed } from '../mix.ts';
import { createNoiseSource, type NoiseStreamSpec } from '../noise/noise-source.ts';
import type { RandomSource } from '../random/random-source.ts';
import { glideTo, seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so a roll peaks near the loudness the other sources hold. */
const TRIM = 1.78;

const VOICES = 2;
const FIRST_ROLL_SECONDS: readonly [number, number] = [3, 10];
const BETWEEN_ROLLS_SECONDS: readonly [number, number] = [20, 55];
/** Surges in a roll, and the time from one to the next. */
const SURGES: readonly [number, number] = [3, 7];
const SURGE_GAP_SECONDS: readonly [number, number] = [0.25, 1.4];
const TAIL_SECONDS: readonly [number, number] = [2.5, 5];
/** 0 is the nearest a roll comes (still distant), 1 the farthest. */
const DISTANCE: readonly [number, number] = [0, 1];
const PAN_REACH = 0.5;
const BED: readonly [number, number] = [0.055, 0.12];
const BED_STEP_SECONDS: readonly [number, number] = [6, 16];
/** Where the voices rest between rolls: dark and silent. */
const REST_HZ = 90;

interface Surge {
  readonly at: number;
  readonly level: number;
  readonly rise: number;
}

interface Roll {
  readonly at: number;
  readonly surges: readonly Surge[];
  readonly cutoffHz: number;
  readonly tail: number;
  readonly pan: number;
  readonly drift: number;
}

function rollTrain(random: RandomSource, startAt: number): () => Roll {
  let at = startAt + random.range(FIRST_ROLL_SECONDS[0], FIRST_ROLL_SECONDS[1]);
  return () => {
    const distance = random.range(DISTANCE[0], DISTANCE[1]);
    const loudness = 1 - 0.5 * distance;
    const count = Math.round(random.range(SURGES[0], SURGES[1]));
    // The loudest surge is often not the first: the rumble builds before it fades.
    const peak = Math.floor(random.range(0, Math.min(3, count)));
    const surges: Surge[] = [];
    let time = at;
    for (let i = 0; i < count; i++) {
      const fromPeak = Math.abs(i - peak);
      surges.push({
        at: time,
        level: loudness * 0.8 ** fromPeak * random.range(0.6, 1),
        rise: random.range(0.15, 0.4) * (1 + distance),
      });
      time += random.range(SURGE_GAP_SECONDS[0], SURGE_GAP_SECONDS[1]);
    }
    const roll = {
      at,
      surges,
      cutoffHz: 380 - 200 * distance,
      tail: random.range(TAIL_SECONDS[0], TAIL_SECONDS[1]),
      pan: random.range(-PAN_REACH, PAN_REACH),
      drift: random.range(-0.2, 0.2),
    };
    at += random.range(BETWEEN_ROLLS_SECONDS[0], BETWEEN_ROLLS_SECONDS[1]);
    return roll;
  };
}

interface Voice {
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
  readonly panner: StereoPannerNode;
}

export const buildThunder: NatureSourceBuilder = (
  context,
  random,
  { startAt, envelope },
  worklets,
) => {
  const streams: NoiseStreamSpec[] = Array.from({ length: VOICES + 1 }, () => ({
    colour: 'brown',
    seed: seedFrom(random),
  }));
  const noise = createNoiseSource(context, streams, worklets);
  const nodes: AudioNode[] = [...noise.nodes];
  const keep = <T extends AudioNode>(node: T): T => {
    nodes.push(node);
    return node;
  };

  const bedFilter = keep(new BiquadFilterNode(context, { type: 'lowpass', frequency: 150 }));
  const bedGain = keep(new GainNode(context, { gain: 0 }));
  noise.connectStream(0, bedFilter);
  bedFilter.connect(bedGain);

  const voices: Voice[] = [];
  for (let v = 0; v < VOICES; v++) {
    const filter = keep(new BiquadFilterNode(context, { type: 'lowpass', frequency: REST_HZ }));
    const gain = keep(new GainNode(context, { gain: 0 }));
    const panner = keep(new StereoPannerNode(context));
    noise.connectStream(1 + v, filter);
    filter.connect(gain).connect(panner);
    voices.push({ filter, gain, panner });
  }
  const trim = keep(new GainNode(context, { gain: TRIM }));
  nodes.push(...connectSummed(context, [bedGain, ...voices.map(({ panner }) => panner)], trim));
  trim.connect(envelope.node);

  /** Schedule one roll on a voice: every surge, then the long grumble away. */
  function play(voice: Voice, roll: Roll): void {
    const t = (param: AudioParam, value: number, from: number, timeConstant: number) =>
      param.setTargetAtTime(value, Math.max(from, startAt), timeConstant);
    const last = roll.surges.at(-1)?.at ?? roll.at;
    t(voice.panner.pan, roll.pan, roll.at - 0.5, 0.05);
    t(
      voice.panner.pan,
      Math.max(-1, Math.min(1, roll.pan + roll.drift)),
      roll.at,
      (last - roll.at + roll.tail) / 3,
    );
    roll.surges.forEach((surge, i) => {
      t(voice.gain.gain, surge.level, surge.at, surge.rise / 3);
      t(
        voice.filter.frequency,
        REST_HZ + (roll.cutoffHz - REST_HZ) * surge.level,
        surge.at,
        surge.rise / 3,
      );
      // Each surge sinks back towards a rumble, never later than the next one arrives.
      const following = roll.surges[i + 1]?.at ?? Infinity;
      const sinkAt = Math.min(surge.at + surge.rise, following - 0.05);
      if (sinkAt > surge.at) t(voice.gain.gain, surge.level * 0.35, sinkAt, 0.5);
    });
    t(voice.gain.gain, 0, last + 0.6, roll.tail / 3);
    t(voice.filter.frequency, REST_HZ, last + 0.3, roll.tail / 2.5);
  }

  // Rolls and the bed draw from their own streams, so neither depends on how far ahead the
  // other was scheduled when a tick ran.
  const bedRandom = random.fork('bed');
  const next = rollTrain(random.fork('rolls'), startAt);
  let roll = next();
  let voice = 0;
  let bedAt = startAt;
  bedGain.gain.setValueAtTime(bedRandom.range(BED[0], BED[1]), startAt);
  function schedule(until: number): void {
    while (roll.at < until) {
      const each = voices[voice];
      if (each) play(each, roll);
      voice = (voice + 1) % VOICES;
      roll = next();
    }
    while (bedAt < until) {
      const arrive = bedAt + bedRandom.range(BED_STEP_SECONDS[0], BED_STEP_SECONDS[1]);
      glideTo(bedGain.gain, bedRandom.range(BED[0], BED[1]), bedAt, arrive);
      bedAt = arrive;
    }
  }

  return { sources: noise.sources, nodes, controls: { schedule } };
};
