/**
 * Deep drone and sub-bass (audio-engine ticket 04): the grounded, physically present low end,
 * an octave below the harmonic centre's root.
 *
 * Three parts, each with its own job:
 * - **Sub**: a pure sine on the drone fundamental (the root an octave down: 49–65 Hz for the
 *   neutral roots), in mono. Felt on headphones and good speakers; a phone can't reproduce it,
 *   so it carries no information the rest depends on. Its level is held steady: the floor
 *   doesn't move.
 * - **Body**: the same fundamental's 2nd to 10th harmonics, without the fundamental, as two
 *   oscillators a fraction of a hertz apart, slightly either side of centre. Phone speakers
 *   reproduce from ~200 Hz, so harmonics 4–8 imply the fundamental (the missing-fundamental
 *   effect): the bass is still perceived where the sub is lost. Harmonic by construction
 *   (a designed spectrum, not saturation), so it is warm and never buzzy.
 * - **Fifth** (optional, `fifth` level): the fifth above the fundamental with the same harmonic
 *   spectrum, quieter, into the body's filter. Gives the drone an open, hollow quality.
 *
 *   body pair → panners → body gain ─┐
 *   fifth → fifth gain ──────────────┴→ low-pass (moves slowly) ─┐
 *   sub (mono) → sub gain ───────────────────────────────────────┴→ high-pass at the
 *   Soundscape's low cut → level (swells with the shared swell) → fade envelope → output
 *
 * The high-pass at `frequency.lowCutHz` keeps inaudible energy from eating headroom. Movement
 * is deliberately small: the body's filter breathes on `lfo-medium`, the body's level drifts
 * on `drift-a`, and the whole drone swells with everything else; the body pair's shimmer slows
 * with movement down to its floor. No pitch drift: the drone is the still point the other
 * Layers move around.
 *
 * Cost per Bloom: 4 sounding oscillators, no LFOs of its own, 15 nodes including its envelope.
 */
import type { ModulationRoute, RoutedDepth } from '../modulation/modulation-bank.ts';
import { smoothGainTo, smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { createBloomLifecycle, type BloomGraph, type BloomShell } from './bloom.ts';
import { beatRateMovement, type Layer, type LayerContext, type LayerDefinition } from './layer.ts';

export type DroneParameter = 'sub' | 'fifth' | 'brightness' | 'movement';

const PARAMETERS: Record<DroneParameter, ParameterDefinition> = {
  /** Sub level relative to the body, 0–1 (cubic taper, as Layer level). */
  sub: { unit: 'level', min: 0, max: 1, default: 0.75, smoothingSeconds: 1.5 },
  /** Fifth level relative to the body, 0–1 (cubic taper). 0 is a bare root. */
  fifth: { unit: 'level', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
  /** The body's low-pass, 0–1 mapped exponentially onto `CUTOFF_RANGE_HZ`. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.55, smoothingSeconds: 2 },
  /** Depth of the drone's (small) movement and of its pair's beat rate, never below the
   *  floor. */
  movement: { unit: 'ratio', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
};

/**
 * The body's low-pass sweep. Low enough to stay a drone at 0, high enough at 1 to reach the
 * 200–600 Hz band phones reproduce, where the body's upper harmonics carry the bass.
 */
const CUTOFF_RANGE_HZ: Range = { min: 220, max: 1400 };
const BUTTERWORTH_Q = 20 * Math.log10(Math.SQRT1_2);

/** Body harmonics, 2nd to 10th of the drone fundamental, falling as 1/n^rolloff. */
const BODY_HARMONICS = { first: 2, last: 10, rolloff: 0.9 } as const;
/**
 * The body pair's beat rate at movement 1, Hz, on the fundamental. Detune is proportional, so
 * harmonic n beats n times faster: even the 8th stays under 0.4 Hz at the default movement.
 * The movement Parameter scales it down to `BEAT_RATE_FLOOR`, so it can never slow into a deep
 * swell or reach 0 (phase-locked, louder).
 */
const BEAT_RATE_HZ: Range = { min: 0.03, max: 0.08 };
/** Level of the body pair's second oscillator: unequal, so the beating never cancels fully. */
const PAIR_SECOND_LEVEL = 0.5;
/** The body's oscillators sit this far either side of centre: low end stays near-mono. */
const BODY_PAN = 0.25;
/** Levels within the drone at sub = fifth = 1 (body is the reference). */
const BODY_LEVEL = 1;
const SUB_LEVEL = 1.1;
const FIFTH_LEVEL = 0.55;

/** At movement 1 (× the Soundscape's depth scale). */
const ROUTES = {
  filter: [{ source: 'lfo-medium', depth: 350 }],
  body: [{ source: 'drift-a', depth: 0.25 }],
  swell: [{ source: 'swell', depth: 1 }],
} as const satisfies Record<string, readonly ModulationRoute[]>;

/**
 * Sets the Layer's level before the master bus (architecture §5.1): the sub's peaks around
 * −22 dBFS, so the low end is present without dominating. Measured: development status,
 * "Deep drone".
 */
const OUTPUT_GAIN = 0.026;

const cutoffCentsFor = (brightness: number, highCutHz: number) =>
  brightness * 1200 * Math.log2(Math.min(CUTOFF_RANGE_HZ.max, highCutHz) / CUTOFF_RANGE_HZ.min);

const gainFor = (level: number, scale: number) => level ** 3 * scale;

interface Controls {
  sub: number;
  fifth: number;
  brightness: number;
  movement: number;
}

interface DroneBloomControls {
  set(name: DroneParameter, value: number, smoothingSeconds: number): void;
}

/** Harmonics `first`–`last` of a fundamental, falling as 1/n^rolloff, seeded phases. */
function bodyWave(context: BaseAudioContext, random: RandomSource, level = 1): PeriodicWave {
  const real = new Float32Array(BODY_HARMONICS.last + 1);
  const imag = new Float32Array(BODY_HARMONICS.last + 1);
  for (let n = BODY_HARMONICS.first; n <= BODY_HARMONICS.last; n++) {
    const phase = random.range(0, 2 * Math.PI);
    const amplitude = level / (n - 1) ** BODY_HARMONICS.rolloff;
    real[n] = amplitude * Math.sin(phase);
    imag[n] = amplitude * Math.cos(phase);
  }
  return new PeriodicWave(context, { real, imag, disableNormalization: true });
}

function buildBloom(
  { context, random, harmony, modulation }: LayerContext,
  soundscape: Soundscape,
  initial: Controls,
  { envelope }: BloomShell,
): BloomGraph<DroneBloomControls> {
  const sources: OscillatorNode[] = [];
  const nodes: AudioNode[] = [];
  const moving: RoutedDepth[] = [];
  const route = (targets: readonly AudioParam[], routes: readonly ModulationRoute[]) => {
    const { output, depths, nodes: routeNodes } = modulation.signal(routes, initial.movement);
    for (const target of targets) output.connect(target);
    nodes.push(...routeNodes);
    moving.push(...depths);
  };
  const detunes: { param: AudioParam; perUnitMovement: number }[] = [];

  const fundamental = harmony.rootHz / 2;
  const { highCutHz, lowCutHz } = soundscape.frequency;
  const { stereoWidth } = soundscape.modulation;

  const highPass = new BiquadFilterNode(context, {
    type: 'highpass',
    frequency: lowCutHz,
    Q: BUTTERWORTH_Q,
  });
  const lowPass = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: CUTOFF_RANGE_HZ.min,
    detune: cutoffCentsFor(initial.brightness, highCutHz),
    Q: BUTTERWORTH_Q,
  });
  // The Layer's level lives in the swell gain, so the swell route is scaled by it too.
  const level = new GainNode(context, { gain: OUTPUT_GAIN });
  highPass.connect(level).connect(envelope.node);
  lowPass.connect(highPass);
  nodes.push(highPass, lowPass, level);
  route([lowPass.detune], ROUTES.filter);
  route(
    [level.gain],
    ROUTES.swell.map(({ source, depth }) => ({ source, depth: depth * OUTPUT_GAIN })),
  );

  // Sub: mono sine, straight to the high-pass (two inputs there: the sub and the low-pass).
  const sub = new OscillatorNode(context, { frequency: fundamental });
  const subGain = new GainNode(context, { gain: gainFor(initial.sub, SUB_LEVEL) });
  sub.connect(subGain).connect(highPass);
  sources.push(sub);
  nodes.push(subGain);

  // Body: the harmonic pair, either side of centre.
  const wave = bodyWave(context, random);
  const quietWave = bodyWave(context, random, PAIR_SECOND_LEVEL);
  const bodyGain = new GainNode(context, { gain: BODY_LEVEL });
  route([bodyGain.gain], ROUTES.body);
  const beat = random.range(BEAT_RATE_HZ.min, BEAT_RATE_HZ.max);
  const side = random.next() < 0.5 ? -1 : 1;
  for (const [pairIndex, offsetHz] of [-beat / 2, beat / 2].entries()) {
    const oscillator = new OscillatorNode(context, {
      frequency: fundamental,
      periodicWave: pairIndex === 0 ? wave : quietWave,
    });
    const perUnitMovement = 1200 * Math.log2((fundamental + offsetHz) / fundamental);
    oscillator.detune.value = perUnitMovement * beatRateMovement(initial.movement);
    detunes.push({ param: oscillator.detune, perUnitMovement });
    const panner = new StereoPannerNode(context, {
      pan: (pairIndex === 0 ? side : -side) * BODY_PAN * stereoWidth,
    });
    oscillator.connect(panner).connect(bodyGain);
    sources.push(oscillator);
    nodes.push(panner);
  }
  nodes.push(bodyGain);

  // Fifth: same spectrum, a fifth up, centred, into the body's filter beside the body.
  const fifth = new OscillatorNode(context, { frequency: fundamental * 1.5, periodicWave: wave });
  const fifthGain = new GainNode(context, { gain: gainFor(initial.fifth, FIFTH_LEVEL) });
  fifth.connect(fifthGain).connect(lowPass);
  bodyGain.connect(lowPass);
  sources.push(fifth);
  nodes.push(fifthGain);

  return {
    sources,
    nodes,
    controls: {
      set(name, value, smoothingSeconds) {
        if (name === 'sub') {
          smoothGainTo(subGain.gain, gainFor(value, SUB_LEVEL), context, smoothingSeconds);
        } else if (name === 'fifth') {
          smoothGainTo(fifthGain.gain, gainFor(value, FIFTH_LEVEL), context, smoothingSeconds);
        } else if (name === 'brightness') {
          smoothTo(lowPass.detune, cutoffCentsFor(value, highCutHz), context, smoothingSeconds);
        } else {
          for (const { gain, depth } of moving) {
            smoothTo(gain.gain, depth * value, context, smoothingSeconds);
          }
          for (const { param, perUnitMovement } of detunes) {
            smoothTo(param, perUnitMovement * beatRateMovement(value), context, smoothingSeconds);
          }
        }
      },
    },
  };
}

function createDrone(layerContext: LayerContext): Layer<DroneParameter> {
  const output = new GainNode(layerContext.context);
  const controls: Controls = {
    sub: PARAMETERS.sub.default,
    fifth: PARAMETERS.fifth.default,
    brightness: PARAMETERS.brightness.default,
    movement: PARAMETERS.movement.default,
  };
  const blooms = createBloomLifecycle(layerContext.context, output, (shell) =>
    buildBloom(layerContext, layerContext.soundscape(), { ...controls }, shell),
  );

  return {
    output,
    start: blooms.start,
    stop: blooms.stop,
    transition: blooms.crossfade,
    dispose: blooms.dispose,
    activity: blooms.activity,
    setParameter(name, value, smoothingSeconds = PARAMETERS[name].smoothingSeconds) {
      controls[name] = value;
      for (const { controls: bloom } of blooms.live) bloom.set(name, value, smoothingSeconds);
    },
  };
}

export const deepDroneLayer: LayerDefinition<DroneParameter> = {
  parameters: PARAMETERS,
  create: createDrone,
};
