/**
 * Atmospheric foundation (audio-engine ticket 03): the wide, slowly breathing bed under
 * everything else. Where the harmonic pad is a clear chord, the foundation is diffuse: the
 * root, fifth and octave as detuned pairs of a spectrally rich wave, under a steep, dark,
 * moving low-pass, spread wide in stereo. It is felt as atmosphere more than heard as notes.
 *
 * Signal path per Bloom:
 *
 *   per tone: two oscillators a fraction of a hertz apart (rich wave, seeded harmonic phases),
 *             each into its own stereo panner → tone gain (amplitude drift)
 *   tones, summed in a fixed order → low-pass → low-pass (24 dB/oct, no resonance)
 *             → output gain → swell gain → fade envelope → Layer output
 *
 * All of its movement comes from the shared modulation bank (routing table below): the
 * filter follows the brightness walk plus two slow sources; the whole bed swells with the
 * swell walk; each tone's level and each oscillator's position wander on their own sources
 * and signs, so the bed breathes and shifts without any part moving in lockstep. Movement
 * scales every route and the pairs' beat rate, never below a floor: turning it down calms the
 * drift and the shimmer, but can never slow the beating into deep minute-long swells or lock
 * the pairs in phase (ticket 13).
 *
 * Tones come from the engine's harmonic centre, so the foundation is always in the pad's key.
 *
 * Cost per Bloom: 6 sounding oscillators, no LFOs of its own (the bank's are shared), 33 nodes
 * including its envelope (performance.test.ts).
 */
import { connectSummed } from '../mix.ts';
import type { ModulationRoute, RoutedDepth } from '../modulation/modulation-bank.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { createBloomLifecycle, type BloomGraph, type BloomShell } from './bloom.ts';
import { beatRateMovement, type Layer, type LayerContext, type LayerDefinition } from './layer.ts';

export type FoundationParameter = 'brightness' | 'movement' | 'width';

const PARAMETERS: Record<FoundationParameter, ParameterDefinition> = {
  /** Low-pass cutoff, 0–1 mapped exponentially onto `CUTOFF_RANGE_HZ`. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.4, smoothingSeconds: 2 },
  /** Depth of every route and of the pairs' beat rate, never below its floor. */
  movement: { unit: 'ratio', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
  /** Stereo spread of the bed and of its movement: 0 = mono, 1 = widest. */
  width: { unit: 'ratio', min: 0, max: 1, default: 0.8, smoothingSeconds: 2 },
};

/**
 * Brightness 0 → 1 sweeps the cutoff exponentially across this (top lowered to the
 * Soundscape's high cut if that is lower), as filter detune in cents so every change, and
 * every route, moves in the log domain. Darker than the pad: the foundation is a bed.
 */
const CUTOFF_RANGE_HZ: Range = { min: 180, max: 2400 };
/** Butterworth, in Web Audio's dB Q units: two in series give a 24 dB/oct slope, no peak. */
const BUTTERWORTH_Q = 20 * Math.log10(Math.SQRT1_2);

/** Ratio to the root and relative level: root, fifth, octave. The octave and fifth recede. */
const TONES = [
  { ratio: 1, weight: 0.7 },
  { ratio: 3 / 2, weight: 0.45 },
  { ratio: 2, weight: 0.35 },
] as const;

/** Harmonics of the oscillator wave, falling as 1/n^rolloff: rich, for the filter to shape. */
const WAVE_HARMONICS = 24;
const WAVE_ROLLOFF = 1.1;
/** Level of the second oscillator of a pair. */
const PAIR_SECOND_LEVEL = 0.6;
/**
 * The pair's beat rate at movement 1, Hz: slow shimmer, never a wobble (well under 1 Hz on
 * every tone, the spec's limit for sustained tones). The movement Parameter scales it down to
 * `BEAT_RATE_FLOOR`, so it can never slow into a deep swell or reach 0 (phase-locked, louder).
 */
const BEAT_RATE_HZ: Range = { min: 0.08, max: 0.3 };
/** Where each oscillator sits, either side of centre (× width; the root sits narrower). */
const PAN_SPREAD: Range = { min: 0.45, max: 0.8 };
const ROOT_PAN_SCALE = 0.6;

/** Cents of cutoff per brightness unit: the brightness walk moves the cutoff like the knob. */
const CENTS_PER_BRIGHTNESS = 1200 * Math.log2(CUTOFF_RANGE_HZ.max / CUTOFF_RANGE_HZ.min);

/**
 * The routing table, at movement 1 (× the Soundscape's depth scale). Filter in cents; pan in
 * pan units × width; tone level as a fraction of the tone's weight; swell as its gain offset.
 */
const ROUTES = {
  filter: [
    { source: 'brightness', depth: CENTS_PER_BRIGHTNESS },
    { source: 'lfo-slow', depth: 500 },
    { source: 'drift-b', depth: 250 },
  ],
  /** Odd and even oscillators wander on different sources, in opposite directions. */
  panOdd: [{ source: 'drift-a', depth: 0.25 }],
  panEven: [{ source: 'drift-b', depth: -0.25 }],
  /** Per tone: root, fifth, octave. */
  tones: [
    [{ source: 'lfo-medium', depth: 0.25 }],
    [{ source: 'drift-a', depth: -0.35 }],
    [{ source: 'drift-b', depth: 0.35 }],
  ],
  swell: [{ source: 'swell', depth: 1 }],
} as const satisfies Record<
  string,
  readonly ModulationRoute[] | readonly (readonly ModulationRoute[])[]
>;

/**
 * Gain after the filters: sets the Layer's level before the master bus so it sits under the
 * pad (architecture §5.1). Measured: see development status, "Atmospheric foundation".
 */
const OUTPUT_GAIN = 0.03;

const cutoffCentsFor = (brightness: number, highCutHz: number) =>
  brightness * 1200 * Math.log2(Math.min(CUTOFF_RANGE_HZ.max, highCutHz) / CUTOFF_RANGE_HZ.min);

interface Controls {
  brightness: number;
  movement: number;
  width: number;
}

interface FoundationBloomControls {
  setBrightness(brightness: number, smoothingSeconds: number): void;
  setMovement(movement: number, smoothingSeconds: number): void;
  setWidth(width: number, smoothingSeconds: number): void;
}

/** The rich wave, with seeded harmonic phases so its peaks are soft (no buzzy alignment). */
function richWave(context: BaseAudioContext, random: RandomSource, level: number): PeriodicWave {
  const real = new Float32Array(WAVE_HARMONICS + 1);
  const imag = new Float32Array(WAVE_HARMONICS + 1);
  for (let n = 1; n <= WAVE_HARMONICS; n++) {
    const phase = random.range(0, 2 * Math.PI);
    const amplitude = level / n ** WAVE_ROLLOFF;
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
): BloomGraph<FoundationBloomControls> {
  const sources: OscillatorNode[] = [];
  const nodes: AudioNode[] = [];
  /** Every routed depth, rescaled by movement (and the pan ones by width too). */
  const moving: { routed: RoutedDepth; perWidth: boolean }[] = [];
  /** A modulation signal from `routes`, connected to every target. */
  const route = (
    targets: readonly AudioParam[],
    routes: readonly ModulationRoute[],
    perWidth = false,
  ) => {
    const scale = initial.movement * (perWidth ? initial.width : 1);
    const { output, depths, nodes: routeNodes } = modulation.signal(routes, scale);
    for (const target of targets) output.connect(target);
    nodes.push(...routeNodes);
    for (const routed of depths) moving.push({ routed, perWidth });
  };
  /** Pair detunes, which scale with movement down to its beat-rate floor. */
  const detunes: { param: AudioParam; perUnitMovement: number }[] = [];
  /** Static pan positions per oscillator, at width 1. */
  const pans: { param: AudioParam; perUnitWidth: number }[] = [];

  const { highCutHz } = soundscape.frequency;
  const { stereoWidth } = soundscape.modulation;
  const filters = [0, 1].map(
    () =>
      new BiquadFilterNode(context, {
        type: 'lowpass',
        frequency: CUTOFF_RANGE_HZ.min,
        detune: cutoffCentsFor(initial.brightness, highCutHz),
        Q: BUTTERWORTH_Q,
      }),
  );
  const [lowPass, secondLowPass] = filters as [BiquadFilterNode, BiquadFilterNode];
  // One modulation signal drives both filters.
  route(
    filters.map(({ detune }) => detune),
    ROUTES.filter,
  );
  const output = new GainNode(context, { gain: OUTPUT_GAIN });
  const swell = new GainNode(context, { gain: 1 });
  lowPass.connect(secondLowPass).connect(output).connect(swell).connect(envelope.node);
  nodes.push(lowPass, secondLowPass, output, swell);
  route([swell.gain], ROUTES.swell);

  const loudWave = richWave(context, random, 1);
  const quietWave = richWave(context, random, PAIR_SECOND_LEVEL);
  const firstSide = random.next() < 0.5 ? -1 : 1;
  const root = harmony.rootHz;

  const toneOutputs: AudioNode[] = [];
  /** Panners sharing each pan movement: alternate oscillators wander on different sources. */
  const oddPans: AudioParam[] = [];
  const evenPans: AudioParam[] = [];
  let oscillatorIndex = 0;
  for (const [index, { ratio, weight }] of TONES.entries()) {
    const frequency = root * ratio;
    const toneGain = new GainNode(context, { gain: weight });
    route(
      [toneGain.gain],
      ROUTES.tones[index]?.map(({ source, depth }) => ({ source, depth: depth * weight })) ?? [],
    );
    nodes.push(toneGain);
    const beat = random.range(BEAT_RATE_HZ.min, BEAT_RATE_HZ.max);
    const panScale = (index === 0 ? ROOT_PAN_SCALE : 1) * stereoWidth;
    const side = index % 2 === 0 ? firstSide : -firstSide;
    for (const [pairIndex, wave] of [loudWave, quietWave].entries()) {
      const offsetHz = pairIndex === 0 ? -beat / 2 : beat / 2;
      const oscillator = new OscillatorNode(context, { frequency, periodicWave: wave });
      const perUnitMovement = 1200 * Math.log2((frequency + offsetHz) / frequency);
      oscillator.detune.value = perUnitMovement * beatRateMovement(initial.movement);
      detunes.push({ param: oscillator.detune, perUnitMovement });
      const position =
        (pairIndex === 0 ? side : -side) * random.range(PAN_SPREAD.min, PAN_SPREAD.max) * panScale;
      const panner = new StereoPannerNode(context, { pan: position * initial.width });
      pans.push({ param: panner.pan, perUnitWidth: position });
      (oscillatorIndex % 2 === 0 ? oddPans : evenPans).push(panner.pan);
      oscillator.connect(panner).connect(toneGain);
      sources.push(oscillator);
      nodes.push(panner);
      oscillatorIndex++;
    }
    toneOutputs.push(toneGain);
  }
  nodes.push(...connectSummed(context, toneOutputs, lowPass));
  const panRoutes = (routes: readonly ModulationRoute[]) =>
    routes.map(({ source, depth }) => ({ source, depth: depth * stereoWidth }));
  route(oddPans, panRoutes(ROUTES.panOdd), true);
  route(evenPans, panRoutes(ROUTES.panEven), true);

  return {
    sources,
    nodes,
    controls: {
      setBrightness(brightness, smoothingSeconds) {
        const cents = cutoffCentsFor(brightness, highCutHz);
        for (const filter of filters) smoothTo(filter.detune, cents, context, smoothingSeconds);
      },
      setMovement(movement, smoothingSeconds) {
        initial = { ...initial, movement };
        retarget(smoothingSeconds);
        for (const { param, perUnitMovement } of detunes) {
          smoothTo(param, perUnitMovement * beatRateMovement(movement), context, smoothingSeconds);
        }
      },
      setWidth(width, smoothingSeconds) {
        initial = { ...initial, width };
        retarget(smoothingSeconds);
        for (const { param, perUnitWidth } of pans) {
          smoothTo(param, perUnitWidth * width, context, smoothingSeconds);
        }
      },
    },
  };

  function retarget(smoothingSeconds: number): void {
    for (const { routed, perWidth } of moving) {
      const scale = initial.movement * (perWidth ? initial.width : 1);
      smoothTo(routed.gain.gain, routed.depth * scale, context, smoothingSeconds);
    }
  }
}

function createFoundation(layerContext: LayerContext): Layer<FoundationParameter> {
  const output = new GainNode(layerContext.context);
  const controls: Controls = {
    brightness: PARAMETERS.brightness.default,
    movement: PARAMETERS.movement.default,
    width: PARAMETERS.width.default,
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
      for (const { controls: bloom } of blooms.live) {
        if (name === 'brightness') bloom.setBrightness(value, smoothingSeconds);
        else if (name === 'movement') bloom.setMovement(value, smoothingSeconds);
        else bloom.setWidth(value, smoothingSeconds);
      }
    },
  };
}

export const atmosphericFoundationLayer: LayerDefinition<FoundationParameter> = {
  parameters: PARAMETERS,
  create: createFoundation,
};
