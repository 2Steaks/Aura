/**
 * A bonfire (ADR 0021): burning wood and the flames around it. Three parts, flickering
 * together:
 *
 *   crackle (drop field `CRACKLE`, worklet or buffer) → high-pass 400 Hz → low-pass 7 kHz ─┐
 *   brown noise → low-pass 260 Hz (the roar of the flames, flickering)                        ├→ summed
 *   pink noise  → band 2.5–6.5 kHz (the hiss of gas and sap, flickering with the roar)       ─┘   → trim → envelope
 *
 * The flicker is a seeded walk of breakpoints a tenth to half a second apart, around a level
 * that itself flares and settles every few seconds: a fire is never steady, but it never jumps.
 * The crackle's runs and pops come from the generator, which flares on its own timing.
 */
import { connectSummed } from '../mix.ts';
import { createNoiseSource } from '../noise/noise-source.ts';
import type { RandomSource } from '../random/random-source.ts';
import { createGeneratedSource } from './generated-source.ts';
import { glideTo, seedFrom, type NatureSourceBuilder } from './source.ts';

/** Calibrated so the bonfire at full weight sits at the same loudness as the other sources. */
const TRIM = 1.41;

const FLICKER_SECONDS: readonly [number, number] = [0.12, 0.45];
const FLARE_SECONDS: readonly [number, number] = [3, 10];
const FLARE: readonly [number, number] = [0.55, 1];
/** How far a flicker moves the flames, as a share of their level. */
const FLICKER_DEPTH = 0.35;

const LEVEL = { crackle: 1.6, roar: 0.45, hiss: 0.35 };

interface Flicker {
  readonly at: number;
  /** The flames' level now, about 0.35–1.35. */
  readonly level: number;
}

function flickerWalk(random: RandomSource, startAt: number): () => Flicker {
  let at = startAt;
  let flare = random.range(FLARE[0], FLARE[1]);
  let flareUntil = startAt + random.range(FLARE_SECONDS[0], FLARE_SECONDS[1]);
  return () => {
    at += random.range(FLICKER_SECONDS[0], FLICKER_SECONDS[1]);
    if (at >= flareUntil) {
      flare = random.range(FLARE[0], FLARE[1]);
      flareUntil = at + random.range(FLARE_SECONDS[0], FLARE_SECONDS[1]);
    }
    return { at, level: flare * (1 + FLICKER_DEPTH * random.range(-1, 1)) };
  };
}

export const buildBonfire: NatureSourceBuilder = (
  context,
  random,
  { startAt, envelope },
  worklets,
) => {
  const crackle = createGeneratedSource(context, 'crackle', seedFrom(random), worklets);
  const noise = createNoiseSource(
    context,
    [
      { colour: 'brown', seed: seedFrom(random) },
      { colour: 'pink', seed: seedFrom(random) },
    ],
    worklets,
  );
  const crackleHigh = new BiquadFilterNode(context, { type: 'highpass', frequency: 400, Q: 0.6 });
  const crackleLow = new BiquadFilterNode(context, { type: 'lowpass', frequency: 7000, Q: 0.6 });
  const crackleGain = new GainNode(context, { gain: LEVEL.crackle });
  const roarFilter = new BiquadFilterNode(context, { type: 'lowpass', frequency: 260, Q: 0.5 });
  const roarGain = new GainNode(context, { gain: 0 });
  const hissHigh = new BiquadFilterNode(context, { type: 'highpass', frequency: 2500, Q: 0.6 });
  const hissLow = new BiquadFilterNode(context, { type: 'lowpass', frequency: 6500, Q: 0.6 });
  const hissGain = new GainNode(context, { gain: 0 });
  const trim = new GainNode(context, { gain: TRIM });

  crackle.output.connect(crackleHigh);
  crackleHigh.connect(crackleLow).connect(crackleGain);
  noise.connectStream(0, roarFilter);
  roarFilter.connect(roarGain);
  noise.connectStream(1, hissHigh);
  hissHigh.connect(hissLow).connect(hissGain);
  const summing = connectSummed(context, [crackleGain, roarGain, hissGain], trim);
  trim.connect(envelope.node);

  const next = flickerWalk(random, startAt);
  let previous = next();
  roarGain.gain.setValueAtTime(LEVEL.roar * previous.level, startAt);
  hissGain.gain.setValueAtTime(LEVEL.hiss * previous.level, startAt);
  function schedule(until: number): void {
    while (previous.at < until) {
      const point = next();
      glideTo(roarGain.gain, LEVEL.roar * point.level, previous.at, point.at);
      // The hiss rises more steeply than the roar as the fire flares.
      glideTo(hissGain.gain, LEVEL.hiss * point.level ** 1.5, previous.at, point.at);
      previous = point;
    }
  }

  return {
    sources: [crackle.lifetime, ...noise.sources],
    nodes: [
      ...crackle.nodes,
      ...noise.nodes,
      crackleHigh,
      crackleLow,
      crackleGain,
      roarFilter,
      roarGain,
      hissHigh,
      hissLow,
      hissGain,
      ...summing,
      trim,
    ],
    controls: { schedule },
  };
};
