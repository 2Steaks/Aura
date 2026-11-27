/**
 * Harmonic pad: the first real AURA Layer (ticket 06). A soft, warm, slowly drifting chord
 * of just-intoned partials.
 *
 * Signal path per start (one Bloom, see the glossary; a start during a fade-out reverses
 * that Bloom's fade, so a Layer never sounds two Blooms, or two chords, at once):
 *
 *   per partial: two slightly detuned oscillators (soft PeriodicWave), each into its own
 *                stereo panner (shared pan drift) → partial gain (amplitude drift)
 *   all partials, summed in a fixed order → low-pass filter (brightness, filter drift)
 *                → output gain → fade envelope → Layer output
 *
 * All slow movement runs at audio rate inside the graph (architecture §8): sine LFOs with
 * seeded, mutually unrelated rates and phases feed AudioParams through depth gains, each LFO
 * shared by two or three partials moving in opposite directions (see DRIFT). Because
 * every rate is drawn independently from the Seed, the combined motion has no common period
 * and doesn't repeat as a recognisable loop. Each LFO is a sine, so every modulated parameter
 * moves smoothly (no steps, no clicks). A control clock with bounded random walks (handoff 2)
 * will later replace the fixed-rate LFOs for longer-scale variation.
 *
 * What it plays comes from the loaded Soundscape, read at each Bloom's start: a root from
 * `harmony.rootsHz`, a chord shape from `harmony.chordShapes` with every tone folded into
 * `harmony.voicingHz`, drift rates, depths and stereo width scaled by `modulation`, and the
 * brightest cutoff capped by `frequency.highCutHz`. The neutral Soundscape holds this Layer's
 * original values, so it sounds exactly as it did before Soundscapes existed.
 *
 * Cost (measured by performance.test.ts): 12 sounding oscillators, 9 LFOs, 68 nodes with the
 * neutral Soundscape's six-tone chord (2 oscillators per tone), the same through any number of
 * restarts (see `start`).
 */
import { createFadeEnvelope } from '../fade-envelope.ts';
import { connectSummed } from '../mix.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import { weightedChoiceWithoutRepeat } from '../random/controlled.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { ChordTone, Soundscape } from '../soundscape/soundscape.ts';
import { foldIntoRange } from '../soundscape/validate.ts';
import type { Layer, LayerContext, LayerDefinition } from './layer.ts';

export type HarmonicPadParameter = 'brightness' | 'movement';

const PARAMETERS: Record<HarmonicPadParameter, ParameterDefinition> = {
  /** Low-pass cutoff, 0–1 mapped exponentially onto `CUTOFF_RANGE_HZ`. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.5, smoothingSeconds: 1.5 },
  /** Depth of every slow drift (amplitude, pan, pitch, filter), 0 = still, 1 = widest. */
  movement: { unit: 'ratio', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
};

/**
 * Brightness 0 → 1 sweeps the cutoff exponentially between these (`max` lowered to the
 * Soundscape's `frequency.highCutHz` if that is lower). The filter's `frequency` stays at
 * `min`; brightness moves its `detune` in cents, so every smoothed change (and the drifts,
 * also in cents) is a ramp in the log domain: even in pitch across the whole sweep rather
 * than rushing through the low octaves (architecture §5.3).
 */
const CUTOFF_RANGE_HZ: Range = { min: 200, max: 4000 };

/**
 * Filter Q. Web Audio's low-pass Q is in dB, not linear: Butterworth (linear 0.707) is
 * −3 dB. Linear 0.6 gives a corner a little softer than Butterworth, with no resonant bump.
 * (Until the foundation review this was 0.6 *dB*, a slightly resonant Q of ~1.07 that put a
 * small peak at the cutoff.)
 */
const FILTER_Q = 20 * Math.log10(0.6);

/**
 * The chord comes from the Soundscape (`harmony`). The neutral one keeps this Layer's
 * original voicing: roots G2–C3 and an open, just-intoned chord with no third (root, fifth,
 * octave, ninth, twelfth, double octave). Pure ratios give beatless, glassy consonance; the
 * slow life comes from the detuned pairs.
 */

/**
 * The oscillator's own harmonic spectrum: 8 harmonics falling as 1/n^1.6, between a triangle's
 * steepness and a sawtooth's, with every harmonic present. Gives the low-pass filter something
 * to shape, and gives phone speakers (little below ~200 Hz) harmonics that imply the low
 * partials, without any buzz.
 */
const WAVE_HARMONICS = 8;
const WAVE_ROLLOFF = 1.6;

/**
 * Each partial is two oscillators a few hundredths of a hertz apart; they beat slowly, a
 * gentle breathing rather than a chorus wobble. Beat rate range in Hz at movement = 1 (the
 * detune scales with movement: at the default 0.6, periods of 8–30 s; at 0, a still unison).
 */
const BEAT_RATE_HZ: Range = { min: 0.055, max: 0.2 };
/** Level of the second oscillator of a pair: unequal, so the beating never cancels fully. */
const PAIR_SECOND_LEVEL = 0.3;

/** Static stereo offset of each oscillator of a pair, either side of its partial's centre. */
const PAIR_PAN_SPREAD = 0.35;

/** Largest static offset of a partial's stereo centre; partials alternate sides. */
const PARTIAL_PAN_OFFSET: Range = { min: 0.1, max: 0.3 };

/**
 * How much of the stereo width (centre offset, pair spread, pan drift) a partial gets: the
 * root stays near the centre, as low frequencies do in any mix, and width grows with height
 * (full width from the twelfth up). Keeps the low end solid and the image balanced.
 */
const stereoWidthFor = (ratio: number) => 0.3 + 0.7 * Math.min(1, (ratio - 1) / 2);

/**
 * Drift depths at movement = 1 and their rate ranges (Hz). Every LFO's rate is drawn from its
 * range per Seed, so no two drifts share a period.
 *
 * LFOs are shared between partials to keep the oscillator count down (architecture §11): each
 * partial gets its own depth gain, and partials sharing an LFO move in opposite directions,
 * so the motion reads as the voicing shifting its balance, pitch relationships and stereo
 * image, never as the whole chord moving in lockstep. `lfos` is how many each drift uses.
 */
const DRIFT = {
  /** Partial level swings by ± this fraction: the voicing's balance slowly shifts. */
  amplitude: { depth: 0.5, rate: { min: 0.011, max: 0.035 }, lfos: 3 },
  /** Partial's stereo centre wanders by ± this. */
  pan: { depth: 0.35, rate: { min: 0.006, max: 0.02 }, lfos: 2 },
  /** Partial pitch wanders by ± this many cents: barely there, keeps it from sounding fixed. */
  pitchCents: { depth: 4, rate: { min: 0.008, max: 0.025 }, lfos: 2 },
  /** Filter cutoff: a slow, wide sweep plus a faster, narrower one, summed (cents). */
  filterSlowCents: { depth: 700, rate: { min: 0.007, max: 0.014 }, lfos: 1 },
  filterFastCents: { depth: 350, rate: { min: 0.02, max: 0.04 }, lfos: 1 },
} as const satisfies Record<string, { depth: number; rate: Range; lfos: number }>;

/**
 * Which of a drift's shared LFOs drives partial `index`, and in which direction. With `count`
 * LFOs, partials `index` and `index + count` share one; with 3 (amplitude) the pairs are
 * root/ninth, fifth/twelfth and octave/double octave, moving in opposite directions; with 2
 * (pitch, pan) the even and the odd partials each share one, alternating direction.
 */
function lfoFor(index: number, count: number): { lfo: number; sign: 1 | -1 } {
  return { lfo: index % count, sign: Math.floor(index / count) % 2 === 0 ? 1 : -1 };
}

/**
 * Gain after the filter: sets the Layer's level before the master bus (architecture §5.1,
 * Layers peak around −20 dBFS). Measured peaks over five Seeds (45 s each, Chromium):
 * −20.0 to −20.4 dBFS at default settings (RMS ≈ −31 dBFS), −18.4 to −18.9 dBFS at maximum
 * level, brightness and movement. The theoretical worst case (every harmonic of every
 * oscillator in phase, every amplitude drift at its peak at movement 1, panned hard to one
 * side, before any filtering) is about −8.4 dBFS, still under the limiter's −1.5 dBFS.
 */
const OUTPUT_GAIN = 0.038;

/**
 * A fade-out can be reversed until this close to its end. Closer than that, the sources'
 * scheduled stop may already be in the audio thread's hands, so the Bloom finishes and the
 * next one starts the moment it is silent: a wait of at most this long, and never an overlap.
 */
const REVIVE_MARGIN_SECONDS = 0.05;

/**
 * Stop time that un-schedules a stop: a later `stop()` call replaces an earlier one (Web Audio
 * spec, AudioScheduledSourceNode), and `stop()` takes no Infinity. Far beyond any session.
 */
const NEVER = Number.MAX_VALUE;

/**
 * Cutoff above `CUTOFF_RANGE_HZ.min`, in cents, for a brightness: the sweep's top is the
 * Soundscape's high cut where that is lower than `CUTOFF_RANGE_HZ.max`.
 */
const cutoffCentsFor = (brightness: number, highCutHz: number) =>
  brightness * 1200 * Math.log2(Math.min(CUTOFF_RANGE_HZ.max, highCutHz) / CUTOFF_RANGE_HZ.min);

/** The values every live Bloom follows; changes reach Blooms that are fading out too. */
interface BloomControls {
  brightness: number;
  movement: number;
}

interface Bloom {
  /**
   * Fade to silence within `fadeSeconds` and then stop. A Bloom already fading out keeps its
   * fade if that ends sooner; otherwise the fade restarts, shorter, from the current level.
   */
  release(fadeSeconds: number): void;
  /**
   * Reverse a fade-out: fade back in from the current level and cancel the stop. False if the
   * fade is too near its end to reverse safely (see `REVIVE_MARGIN_SECONDS`).
   */
  revive(): boolean;
  /** Context time at which a released Bloom is silent and stopped; Infinity while sounding. */
  readonly silentAt: number;
  setBrightness(brightness: number, smoothingSeconds: number): void;
  setMovement(movement: number, smoothingSeconds: number): void;
}

/** A sine LFO starting at a random phase: sin(2π·rate·t + phase). */
function sineLfo(context: BaseAudioContext, random: RandomSource, rate: number): OscillatorNode {
  const phase = random.range(0, 2 * Math.PI);
  const wave = new PeriodicWave(context, {
    real: [0, Math.sin(phase)],
    imag: [0, Math.cos(phase)],
    disableNormalization: true,
  });
  return new OscillatorNode(context, { frequency: rate, periodicWave: wave });
}

/** The soft oscillator wave at a given level (un-normalised, so levels are exact). */
function softWave(context: BaseAudioContext, level: number): PeriodicWave {
  return new PeriodicWave(context, {
    real: new Float32Array(WAVE_HARMONICS + 1),
    imag: Float32Array.from({ length: WAVE_HARMONICS + 1 }, (_, n) =>
      n === 0 ? 0 : level / n ** WAVE_ROLLOFF,
    ),
    disableNormalization: true,
  });
}

/** The Soundscape's chord: one of its shapes (weighted), every tone folded into the register. */
function chooseChord(random: RandomSource, root: number, harmony: Soundscape['harmony']) {
  const shapes = harmony.chordShapes;
  // A choice draws from the Random source only when there is one to make, so adding this
  // left single-shape Soundscapes (the neutral one) sample-identical to before.
  const index =
    shapes.length > 1
      ? weightedChoiceWithoutRepeat(
          random,
          shapes.map(({ weight }) => weight),
        ).next()
      : 0;
  const tones: readonly ChordTone[] = shapes[index]?.tones ?? [];
  return tones.map(({ ratio, weight }) => {
    const unfolded = root * ratio;
    const frequency = foldIntoRange(unfolded, harmony.voicingHz);
    // Folding moves by whole octaves, so this factor is an exact power of two.
    return { frequency, ratio: ratio * (frequency / unfolded), weight };
  });
}

function startBloom(
  { context, random }: LayerContext,
  soundscape: Soundscape,
  initial: BloomControls,
  destination: AudioNode,
  startAt: number,
  onSilent: () => void,
): Bloom {
  const sources: OscillatorNode[] = [];
  const nodes: AudioNode[] = [];
  /** Params whose value is `perUnitMovement × movement`, retargeted when movement changes. */
  const movementScaled: { param: AudioParam; perUnitMovement: number }[] = [];
  const scaleWithMovement = (param: AudioParam, perUnitMovement: number) => {
    param.value = perUnitMovement * initial.movement;
    movementScaled.push({ param, perUnitMovement });
  };

  const { rateScale, depthScale, stereoWidth } = soundscape.modulation;

  /** `count` sine LFOs, each at its own seeded rate within `rate` (scaled by the Soundscape). */
  function lfos(count: number, rate: Range): OscillatorNode[] {
    return Array.from({ length: count }, () => {
      const lfo = sineLfo(context, random, random.range(rate.min, rate.max) * rateScale);
      sources.push(lfo);
      return lfo;
    });
  }

  /**
   * Route `lfo` into every target through one depth gain: peak deviation
   * `depth × movement × the Soundscape's depth scale`.
   */
  function modulate(
    lfo: AudioNode | undefined,
    targets: readonly (AudioParam | AudioNode)[],
    depth: number,
  ): void {
    if (!lfo) return;
    const amount = new GainNode(context);
    scaleWithMovement(amount.gain, depth * depthScale);
    lfo.connect(amount);
    for (const target of targets) {
      if (target instanceof AudioParam) amount.connect(target);
      else amount.connect(target);
    }
    nodes.push(amount);
  }

  const { highCutHz } = soundscape.frequency;
  const envelope = createFadeEnvelope(context);
  const filter = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: CUTOFF_RANGE_HZ.min,
    detune: cutoffCentsFor(initial.brightness, highCutHz),
    Q: FILTER_Q,
  });
  // The two filter drifts meet in one node before the detune param: a param with a non-zero
  // value (the brightness, in cents) and two connections adds them in a run-dependent order,
  // breaking sample-identical renders (see mix.ts).
  const filterDrift = new GainNode(context);
  filterDrift.connect(filter.detune);
  nodes.push(filterDrift);
  const [filterSlow] = lfos(DRIFT.filterSlowCents.lfos, DRIFT.filterSlowCents.rate);
  const [filterFast] = lfos(DRIFT.filterFastCents.lfos, DRIFT.filterFastCents.rate);
  modulate(filterSlow, [filterDrift], DRIFT.filterSlowCents.depth);
  modulate(filterFast, [filterDrift], DRIFT.filterFastCents.depth);
  const output = new GainNode(context, { gain: OUTPUT_GAIN });
  filter.connect(output).connect(envelope.node).connect(destination);
  nodes.push(filter, output, envelope.node);

  const loudWave = softWave(context, 1);
  const quietWave = softWave(context, PAIR_SECOND_LEVEL);
  const { rootsHz } = soundscape.harmony;
  const root = rootsHz[Math.floor(random.next() * rootsHz.length)] ?? rootsHz[0] ?? 110;
  const chord = chooseChord(random, root, soundscape.harmony);

  const amplitudeLfos = lfos(DRIFT.amplitude.lfos, DRIFT.amplitude.rate);
  const pitchLfos = lfos(DRIFT.pitchCents.lfos, DRIFT.pitchCents.rate);
  const panLfos = lfos(DRIFT.pan.lfos, DRIFT.pan.rate);

  const partials: AudioNode[] = [];
  const firstSide = random.next() < 0.5 ? -1 : 1;
  for (const [index, { frequency, ratio, weight }] of chord.entries()) {
    const width = stereoWidthFor(ratio) * stereoWidth;
    const beat = random.range(BEAT_RATE_HZ.min, BEAT_RATE_HZ.max);
    const centreSide = index % 2 === 0 ? firstSide : -firstSide;
    const centre =
      centreSide * width * random.range(PARTIAL_PAN_OFFSET.min, PARTIAL_PAN_OFFSET.max);
    const louderSide = random.next() < 0.5 ? -1 : 1;
    const partialGain = new GainNode(context, { gain: weight });
    const amplitude = lfoFor(index, DRIFT.amplitude.lfos);
    modulate(
      amplitudeLfos[amplitude.lfo],
      [partialGain.gain],
      amplitude.sign * weight * DRIFT.amplitude.depth,
    );
    nodes.push(partialGain);

    const pair = [
      { wave: loudWave, offsetHz: -beat / 2, side: louderSide },
      { wave: quietWave, offsetHz: beat / 2, side: -louderSide },
    ];
    const oscillators = pair.map(({ wave, offsetHz, side }) => {
      const oscillator = new OscillatorNode(context, { frequency, periodicWave: wave });
      // The pair's detune (cents) scales with movement: at 0 the pair is a still unison.
      scaleWithMovement(oscillator.detune, 1200 * Math.log2((frequency + offsetHz) / frequency));
      const panner = new StereoPannerNode(context, {
        pan: centre + side * width * PAIR_PAN_SPREAD,
      });
      oscillator.connect(panner).connect(partialGain);
      sources.push(oscillator);
      nodes.push(panner);
      return { oscillator, panner };
    });
    // The pitch and pan drifts move both oscillators of a pair together, so the pair's beat
    // rate and stereo spread stay constant as the partial wanders.
    const pitch = lfoFor(index, DRIFT.pitchCents.lfos);
    modulate(
      pitchLfos[pitch.lfo],
      oscillators.map(({ oscillator }) => oscillator.detune),
      pitch.sign * DRIFT.pitchCents.depth,
    );
    const pan = lfoFor(index, DRIFT.pan.lfos);
    modulate(
      panLfos[pan.lfo],
      oscillators.map(({ panner }) => panner.pan),
      pan.sign * width * DRIFT.pan.depth,
    );
    partials.push(partialGain);
  }
  nodes.push(...connectSummed(context, partials, filter));

  for (const source of sources) source.start(startAt);
  envelope.fadeIn(startAt);

  const [first] = sources;
  if (first) {
    first.onended = () => {
      for (const source of sources) source.disconnect();
      for (const node of nodes) node.disconnect();
      onSilent();
    };
  }

  let silentAt = Infinity;
  return {
    get silentAt() {
      return silentAt;
    },
    release(fadeSeconds) {
      if (context.currentTime + fadeSeconds >= silentAt) return;
      silentAt = envelope.fadeOut(fadeSeconds);
      // A later stop() call replaces an earlier one, so a shorter release stops sooner.
      for (const source of sources) source.stop(silentAt);
    },
    revive() {
      if (silentAt === Infinity) return true;
      if (context.currentTime + REVIVE_MARGIN_SECONDS >= silentAt) return false;
      silentAt = Infinity;
      envelope.fadeIn();
      for (const source of sources) source.stop(NEVER);
      return true;
    },
    setBrightness(brightness, smoothingSeconds) {
      smoothTo(filter.detune, cutoffCentsFor(brightness, highCutHz), context, smoothingSeconds);
    },
    setMovement(movement, smoothingSeconds) {
      for (const { param, perUnitMovement } of movementScaled) {
        smoothTo(param, perUnitMovement * movement, context, smoothingSeconds);
      }
    },
  };
}

function createHarmonicPad(layerContext: LayerContext): Layer<HarmonicPadParameter> {
  const { context } = layerContext;
  const output = new GainNode(context);
  const controls: BloomControls = {
    brightness: PARAMETERS.brightness.default,
    movement: PARAMETERS.movement.default,
  };
  /**
   * Every Bloom whose sources haven't ended. At most one is audible: a second exists only
   * for the moments between a Bloom's silence and its sources' `ended` event.
   */
  const live = new Set<Bloom>();
  /** The latest Bloom, sounding or fading out, until it has gone silent. */
  let bloom: Bloom | null = null;
  let playing = false;
  let disposed = false;

  return {
    output,
    start() {
      if (playing || disposed) return;
      playing = true;
      // A start during a fade-out turns that fade around rather than starting a second Bloom
      // alongside it: no doubled cost, and no second chord over the first.
      if (bloom?.revive()) return;
      // Otherwise a new Bloom, starting once any previous one is silent (at most
      // REVIVE_MARGIN_SECONDS from now), so two never sound together.
      const startAt = Math.max(context.currentTime, bloom?.silentAt ?? 0);
      const next = startBloom(
        layerContext,
        layerContext.soundscape(),
        controls,
        output,
        startAt,
        () => {
          live.delete(next);
          if (bloom === next) bloom = null;
          if (disposed && live.size === 0) output.disconnect();
        },
      );
      live.add(next);
      bloom = next;
    },
    stop(fadeSeconds) {
      if (!playing) return;
      playing = false;
      bloom?.release(fadeSeconds);
    },
    setParameter(name, value) {
      const { smoothingSeconds } = PARAMETERS[name];
      if (name === 'brightness') {
        controls.brightness = value;
        for (const each of live) each.setBrightness(value, smoothingSeconds);
      } else {
        controls.movement = value;
        for (const each of live) each.setMovement(value, smoothingSeconds);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      // Blooms release themselves once their fade (scheduled by `stop`) has finished.
      if (live.size === 0) output.disconnect();
    },
  };
}

export const harmonicPadLayer: LayerDefinition<HarmonicPadParameter> = {
  parameters: PARAMETERS,
  create: createHarmonicPad,
};
