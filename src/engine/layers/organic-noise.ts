/**
 * Organic noise (audio-engine ticket 05): breath and weather. Up to three coloured noise
 * streams, each shaped into its own band and moving on its own, so together they read as
 * rain, wind and air rather than as hiss.
 *
 * | Band   | Source                 | Shape                          | Movement                            |
 * | ------ | ---------------------- | ------------------------------ | ----------------------------------- |
 * | `rain` | pink                   | wide band-pass around 900 Hz   | filter on the brightness walk, level on `drift-a` |
 * | `wind` | brown                  | band-pass around 320 Hz        | gusts: filter and level together on `drift-b` (louder is brighter) |
 * | `air`  | pink (its own stream)  | band-pass around 3.5 kHz, quiet | filter on `lfo-slow`, level on `lfo-medium` |
 *
 *   noise streams (AudioWorklet, or looping buffers as fallback) → band-pass per band
 *   → band gain (the Soundscape's colour weight, moving) → summed → low-pass guard at the
 *   Soundscape's high cut (5 kHz at most) → level (shared swell) → fade envelope → output
 *
 * Which bands exist comes from the Soundscape's `texture.noiseColours` (`pink` → rain, `brown`
 * → wind, `air` → air); a colour with weight 0 isn't built at all. White noise is never
 * output: it only feeds the colour filters (`noise/colours.ts`). Every band-pass is wide
 * (Q ≤ 1, `filter-limits.ts`), so nothing whistles.
 *
 * Cost per Bloom with all three bands: one AudioWorklet node (or three buffer sources), no
 * oscillators, no LFOs of its own, 20 nodes including its envelope.
 */
import type { ModulationRoute, RoutedDepth } from '../modulation/modulation-bank.ts';
import { connectSummed } from '../mix.ts';
import { createNoiseBedPlayer, type NoiseBedBank } from '../beds/player.ts';
import { createNoiseSource, type NoiseStreamSpec } from '../noise/noise-source.ts';
import type { NoiseColour } from '../noise/colours.ts';
import { bandpassQ, MAX_SHELVING_Q_DB } from '../params/filter-limits.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { createBloomLifecycle, type BloomGraph, type BloomShell } from './bloom.ts';
import type { Layer, LayerContext, LayerDefinition } from './layer.ts';

export type NoiseParameter = 'brightness' | 'movement' | 'low';

const PARAMETERS: Record<NoiseParameter, ParameterDefinition> = {
  /** Moves every band up or down together: 0.5 is as designed, ±1 octave at the ends. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.5, smoothingSeconds: 2 },
  /** Depth of the weather: swells, gusts and filter motion. 0 holds the noise steady. */
  movement: { unit: 'ratio', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
  /**
   * How much of the low band (the brown `wind` band) is in: 0.5 is as designed, 0 sets it
   * `LOW_FLOOR_DB` back, 1 brings it `LOW_CEILING_DB` forward (Coloured noise's Colour field).
   */
  low: { unit: 'ratio', min: 0, max: 1, default: 0.5, smoothingSeconds: 1 },
};

type BandId = 'rain' | 'wind' | 'air';

interface BandSpec {
  readonly colour: NoiseColour;
  /** Which Soundscape colour weight enables and scales this band. */
  readonly weight: keyof Soundscape['texture']['noiseColours'];
  readonly centreHz: number;
  /** Linear band-pass Q, capped at `MAX_BANDPASS_Q`. */
  readonly q: number;
  /** Relative level, before the Soundscape's weight. */
  readonly level: number;
  /** At movement 1: filter detune in cents, level as a fraction. */
  readonly filter: readonly ModulationRoute[];
  readonly amplitude: readonly ModulationRoute[];
}

const BANDS: Record<BandId, BandSpec> = {
  rain: {
    colour: 'pink',
    weight: 'pink',
    centreHz: 900,
    q: 0.5,
    level: 1,
    filter: [{ source: 'brightness', depth: 1600 }],
    amplitude: [{ source: 'drift-a', depth: 0.75 }],
  },
  wind: {
    colour: 'brown',
    weight: 'brown',
    centreHz: 320,
    q: 0.6,
    level: 1.4,
    filter: [{ source: 'drift-b', depth: 800 }],
    amplitude: [{ source: 'drift-b', depth: 0.95 }],
  },
  air: {
    colour: 'pink',
    weight: 'air',
    centreHz: 3500,
    q: 0.8,
    level: 0.35,
    filter: [{ source: 'lfo-slow', depth: 400 }],
    amplitude: [{ source: 'lfo-medium', depth: 0.7 }],
  },
};
const BAND_IDS = Object.keys(BANDS) as BandId[];

/** Brightness 0 → 1 moves every band from −1 to +1 octave around its design centre. */
const BRIGHTNESS_SPAN_CENTS = 2400;
/** The guard low-pass never sits above this, whatever the Soundscape's high cut. */
const GUARD_MAX_HZ = 5000;
/** Shared swell, at movement 1. */
const SWELL_ROUTE: readonly ModulationRoute[] = [{ source: 'swell', depth: 1 }];

/**
 * Sets the Layer's level before the master bus (architecture §5.1): a texture under the
 * tones, never a fan. Measured: development status, "Organic noise".
 */
const OUTPUT_GAIN = 0.5;

const brightnessCents = (brightness: number) => (brightness - 0.5) * BRIGHTNESS_SPAN_CENTS;

/** The low band's reach either side of its design level, dB (`low` 0 and 1). */
export const LOW_FLOOR_DB = -18;
export const LOW_CEILING_DB = 6;
/** `low` to the low band's gain, linear in dB each side of its design centre. */
export function lowBandGain(low: number): number {
  const at = Math.min(1, Math.max(0, low));
  const db = at <= 0.5 ? LOW_FLOOR_DB * ((0.5 - at) / 0.5) : LOW_CEILING_DB * ((at - 0.5) / 0.5);
  return 10 ** (db / 20);
}
/** The band `low` scales. */
const LOW_BAND: BandId = 'wind';
/**
 * The low band's share of the noise's loudness at its design level, measured on Coloured noise
 * (the one Soundscape that exposes `low`): at `low` 0 and 1 it lands within 0.5 dB of the
 * model. `lowLevelling` holds the loudness as the band moves, so `low` changes the colour, not
 * the level.
 */
const LOW_LOUDNESS_SHARE = 0.77;
/** The gain that keeps the noise as loud as designed at a given `low`. */
export function lowLevelling(low: number): number {
  const power = lowBandGain(low) ** 2;
  return 1 / Math.sqrt(1 + LOW_LOUDNESS_SHARE * (power - 1));
}

interface Controls {
  brightness: number;
  movement: number;
  low: number;
}

interface NoiseBloomControls {
  setBrightness(brightness: number, smoothingSeconds: number): void;
  setMovement(movement: number, smoothingSeconds: number): void;
  setLow(low: number, smoothingSeconds: number): void;
}

function buildBloom(
  { context, random, modulation }: LayerContext,
  soundscape: Soundscape,
  initial: Controls,
  allowWorklet: boolean,
  { envelope }: BloomShell,
): BloomGraph<NoiseBloomControls> & { readonly kind: 'worklet' | 'buffer' } {
  const nodes: AudioNode[] = [];
  const moving: RoutedDepth[] = [];
  const route = (targets: readonly AudioParam[], routes: readonly ModulationRoute[]) => {
    const { output, depths, nodes: routeNodes } = modulation.signal(routes, initial.movement);
    for (const target of targets) output.connect(target);
    nodes.push(...routeNodes);
    moving.push(...depths);
  };

  const weights = soundscape.texture.noiseColours;
  const bands = BAND_IDS.filter((id) => weights[BANDS[id].weight] > 0);
  // A seed per band from this Layer's stream: the same Seed, the same weather.
  const streams: NoiseStreamSpec[] = bands.map((id) => ({
    colour: BANDS[id].colour,
    seed: Math.floor(random.next() * 2 ** 32),
  }));
  const noise = createNoiseSource(context, streams, allowWorklet);
  nodes.push(...noise.nodes);

  const guard = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: Math.min(GUARD_MAX_HZ, soundscape.frequency.highCutHz),
    Q: MAX_SHELVING_Q_DB,
  });
  const level = new GainNode(context, { gain: OUTPUT_GAIN });
  // Holds the loudness as `low` moves; only built with a low band (exactly 1 at its design).
  const levelling =
    weights[BANDS[LOW_BAND].weight] > 0
      ? new GainNode(context, { gain: lowLevelling(initial.low) })
      : null;
  if (levelling) {
    guard.connect(levelling).connect(level).connect(envelope.node);
    nodes.push(levelling);
  } else {
    guard.connect(level).connect(envelope.node);
  }
  nodes.push(guard, level);
  route(
    [level.gain],
    SWELL_ROUTE.map(({ source, depth }) => ({ source, depth: depth * OUTPUT_GAIN })),
  );

  const filters: BiquadFilterNode[] = [];
  // After the low band's own (moving) gain, so its weather keeps its shape at any amount.
  let lowTrim: GainNode | null = null;
  const bandOutputs = bands.map((id, index) => {
    const spec = BANDS[id];
    const filter = new BiquadFilterNode(context, {
      type: 'bandpass',
      frequency: spec.centreHz,
      detune: brightnessCents(initial.brightness),
      Q: bandpassQ(spec.q),
    });
    const bandLevel = spec.level * weights[spec.weight];
    const gain = new GainNode(context, { gain: bandLevel });
    noise.connectStream(index, filter);
    filter.connect(gain);
    route([filter.detune], spec.filter);
    route(
      [gain.gain],
      spec.amplitude.map(({ source, depth }) => ({ source, depth: depth * bandLevel })),
    );
    filters.push(filter);
    nodes.push(filter, gain);
    if (id !== LOW_BAND) return gain;
    lowTrim = new GainNode(context, { gain: lowBandGain(initial.low) });
    gain.connect(lowTrim);
    nodes.push(lowTrim);
    return lowTrim;
  });
  nodes.push(...connectSummed(context, bandOutputs, guard));

  return {
    kind: noise.kind,
    sources: noise.sources,
    nodes,
    controls: {
      setBrightness(brightness, smoothingSeconds) {
        for (const filter of filters) {
          smoothTo(filter.detune, brightnessCents(brightness), context, smoothingSeconds);
        }
      },
      setMovement(movement, smoothingSeconds) {
        for (const { gain, depth } of moving) {
          smoothTo(gain.gain, depth * movement, context, smoothingSeconds);
        }
      },
      setLow(low, smoothingSeconds) {
        if (lowTrim) smoothTo(lowTrim.gain, lowBandGain(low), context, smoothingSeconds);
        if (levelling) smoothTo(levelling.gain, lowLevelling(low), context, smoothingSeconds);
      },
    },
  };
}

/** The bed's post-room brightness: a low-pass whose detune the Colour control moves. */
const BED_BRIGHTNESS_HZ = 2500;

/**
 * The bed branch of the noise Layer (ADR 0031): a rendered Coloured noise bed, with its room
 * already in it, filtered by the listener's Colour control. The Layer's live sends are forced
 * to zero by the LayerBank while this plays, so the room is not added twice.
 */
function buildBedBloom(
  { context, clock }: LayerContext,
  initial: Controls,
  bank: NoiseBedBank,
  shell: BloomShell,
  onError: (error: unknown) => void,
): BloomGraph<NoiseBloomControls> & { readonly kind: 'bed' } {
  const nodes: AudioNode[] = [];
  const lowShelf = new BiquadFilterNode(context, {
    type: 'lowshelf',
    frequency: 320,
    gain: 20 * Math.log10(lowBandGain(initial.low)),
  });
  const colour = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: BED_BRIGHTNESS_HZ,
    detune: brightnessCents(initial.brightness),
    Q: MAX_SHELVING_Q_DB,
  });
  // The bed was rendered at the design low (0.5): keep the same loudness compensation.
  const levelling = new GainNode(context, {
    gain: lowLevelling(initial.low) / lowLevelling(0.5),
  });
  lowShelf.connect(colour).connect(levelling).connect(shell.envelope.node);
  nodes.push(lowShelf, colour, levelling);
  const player = createNoiseBedPlayer(context, clock, lowShelf, bank, onError);
  player.start(shell.startAt);
  const standIn = new ConstantSourceNode(context, { offset: 0 });
  return {
    kind: 'bed',
    sources: [standIn],
    nodes,
    controls: {
      setBrightness(brightness, smoothingSeconds) {
        smoothTo(colour.detune, brightnessCents(brightness), context, smoothingSeconds);
      },
      setMovement() {
        // The bed's movement is baked into the render (ADR 0031).
      },
      setLow(low, smoothingSeconds) {
        smoothTo(lowShelf.gain, 20 * Math.log10(lowBandGain(low)), context, smoothingSeconds);
        smoothTo(levelling.gain, lowLevelling(low) / lowLevelling(0.5), context, smoothingSeconds);
      },
    },
    onRelease(silentAt) {
      player.stop(silentAt);
    },
    onRevive() {
      player.start(context.currentTime);
    },
    onSilent() {
      player.dispose();
    },
  };
}

function createNoise(layerContext: LayerContext): Layer<NoiseParameter> {
  const output = new GainNode(layerContext.context);
  const controls: Controls = {
    brightness: PARAMETERS.brightness.default,
    movement: PARAMETERS.movement.default,
    low: PARAMETERS.low.default,
  };
  /** A failed bed falls back to live noise; it stays live until the app supplies a new bed. */
  let forceLive = false;
  /** Whether the Bloom sounding now is a bed (the live sends are turned off while it is). */
  let bedActive = false;
  const blooms = createBloomLifecycle(layerContext.context, output, (shell) => {
    const bank =
      !forceLive && layerContext.quality().preRenderedNoise ? layerContext.noiseBed() : null;
    if (bank) {
      const graph = buildBedBloom(layerContext, { ...controls }, bank, shell, (error: unknown) => {
        forceLive = true;
        bedActive = false;
        blooms.crossfade(2);
        console.warn('AURA: the noise bed failed; back to live noise.', error);
      });
      bedActive = true;
      return graph;
    }
    const graph = buildBloom(
      layerContext,
      layerContext.soundscape(),
      { ...controls },
      layerContext.worklets,
      shell,
    );
    bedActive = false;
    return graph;
  });

  return {
    output,
    start: blooms.start,
    stop: blooms.stop,
    transition: blooms.crossfade,
    dispose: blooms.dispose,
    activity: blooms.activity,
    qualityChanged(seconds) {
      const wants =
        !forceLive && layerContext.quality().preRenderedNoise && layerContext.noiseBed() !== null;
      if (wants !== bedActive) blooms.crossfade(seconds);
    },
    dry() {
      // The source the current tier and Preset want (not just the last Bloom built), so the
      // engine-owned sends are right at a load, a transition and the next start.
      return (
        !forceLive && layerContext.quality().preRenderedNoise && layerContext.noiseBed() !== null
      );
    },
    setParameter(name, value, smoothingSeconds = PARAMETERS[name].smoothingSeconds) {
      controls[name] = value;
      for (const { controls: bloom } of blooms.live) {
        if (name === 'brightness') bloom.setBrightness(value, smoothingSeconds);
        else if (name === 'low') bloom.setLow(value, smoothingSeconds);
        else bloom.setMovement(value, smoothingSeconds);
      }
    },
  };
}

export const organicNoiseLayer: LayerDefinition<NoiseParameter> = {
  parameters: PARAMETERS,
  create: createNoise,
};
