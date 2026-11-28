/**
 * Environmental texture (audio-engine ticket 07): the space feels inhabited. Sparse, soft
 * texture events appear at irregular times, cued by the generative director (when, which
 * kind, which chord tone); this Layer shapes and plays each one.
 *
 * | Kind        | Source                                  | Register     | Attack      | Decay    |
 * | ----------- | --------------------------------------- | ------------ | ----------- | -------- |
 * | `glint`     | sine with faint 2nd and 3rd harmonics   | 880–2640 Hz  | 60–150 ms   | 2.5–5 s  |
 * | `grain`     | pink noise through two Q 1 band-passes  | 500–2000 Hz  | 120–350 ms  | 0.8–2.2 s |
 * | `resonance` | soft wave (6 harmonics, 1/n²)           | 160–480 Hz   | 1–2.5 s     | 6–11 s   |
 *
 * An event's tone is its cue's chord tone, moved by octaves into its kind's register (which
 * octave, the pan, the level within `LEVEL_DB` and the envelope's times are drawn from the
 * event's own sub-stream). Every envelope rises on a raised cosine (no slope step at the
 * start) and falls exponentially to −60 dB, then to exact silence, so nothing startles.
 *
 *   event source → (grain: two band-passes) → event envelope → panner → slot k of a fixed
 *   summing chain → guard low-pass (brightness) → level (shared swell) → fade envelope → output
 *
 * Caps: at most `MAX_EVENTS` sound at once, and at most `MAX_TONAL_EVENTS` of them use an
 * oscillator (the pads can peak at 20 of the 32-oscillator budget mid-change, the foundation
 * and drone take 10). A cue that would exceed a cap is skipped: the texture is sparse by
 * design, and a skipped event is never heard as missing. Events are built when cued, up to the
 * director's cue horizon (5 s) ahead, and their nodes are disconnected once they end, so a long session
 * holds only the events sounding now and those cued within the horizon.
 */
import type { TextureCue, TextureEventKind } from '../director/director.ts';
import type { ModulationRoute } from '../modulation/modulation-bank.ts';
import { colourFilter, whiteNoise } from '../noise/colours.ts';
import { bandpassQ, MAX_SHELVING_Q_DB } from '../params/filter-limits.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { Range } from '../range.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { createBloomLifecycle, type BloomGraph, type BloomShell } from './bloom.ts';
import type { EventStats, Layer, LayerContext, LayerDefinition } from './layer.ts';

export type TextureParameter = 'brightness' | 'width';

const PARAMETERS: Record<TextureParameter, ParameterDefinition> = {
  /** The guard low-pass, 0–1 mapped exponentially onto `GUARD_RANGE_HZ`. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.6, smoothingSeconds: 2 },
  /** How far events spread across the stereo image (× the Soundscape's width), from new events on. */
  width: { unit: 'ratio', min: 0, max: 1, default: 0.8, smoothingSeconds: 0 },
};

interface KindSpec {
  /** The event's tone is moved by octaves into this register. */
  readonly registerHz: Range;
  readonly attackSeconds: Range;
  /** From the peak to exact silence. */
  readonly decaySeconds: Range;
  /** Peak level before the Layer's output gain. */
  readonly level: number;
  /** Largest |pan| at width 1 and the Soundscape's full stereo width. */
  readonly pan: number;
  /** True if the event sounds an oscillator (counted against `MAX_TONAL_EVENTS`). */
  readonly tonal: boolean;
}

const KINDS: Record<TextureEventKind, KindSpec> = {
  glint: {
    registerHz: { min: 880, max: 2640 },
    attackSeconds: { min: 0.06, max: 0.15 },
    decaySeconds: { min: 2.5, max: 5 },
    level: 0.5,
    pan: 0.85,
    tonal: true,
  },
  grain: {
    registerHz: { min: 500, max: 2000 },
    attackSeconds: { min: 0.12, max: 0.35 },
    decaySeconds: { min: 0.8, max: 2.2 },
    // Narrow-band pink noise is quiet (RMS ≈ 0.01 through the two band-passes).
    level: 27,
    pan: 0.65,
    tonal: false,
  },
  resonance: {
    registerHz: { min: 160, max: 480 },
    attackSeconds: { min: 1, max: 2.5 },
    decaySeconds: { min: 6, max: 11 },
    level: 0.6,
    pan: 0.35,
    tonal: true,
  },
};

/** Each event's peak varies within this many dB below its kind's level. */
const LEVEL_DB: Range = { min: -8, max: 0 };
/** Events sounding at once, and of those, events sounding an oscillator. */
export const MAX_EVENTS = 4;
export const MAX_TONAL_EVENTS = 2;
/** The decay falls to this level (−60 dB) before its last step to exact silence. */
const DECAY_FLOOR = 1e-3;
/** Envelope curve resolution: points in the attack and in the decay. */
const ATTACK_POINTS = 32;
const DECAY_POINTS = 96;
/** The grains' shared pink noise, mono; each grain reads from a random offset. */
const GRAIN_NOISE_SECONDS = 4;
/** Brightness 0 → 1 sweeps the guard low-pass between these (capped at the Soundscape's high cut). */
const GUARD_RANGE_HZ: Range = { min: 1500, max: 6000 };
/** Shared swell, at full depth: the texture breathes with the rest. */
const SWELL_ROUTE: readonly ModulationRoute[] = [{ source: 'swell', depth: 1 }];
/**
 * Sets the Layer's level before the master bus (architecture §5.1): heard as detail, never as
 * a melody. Measured: development status, "Environmental texture".
 */
const OUTPUT_GAIN = 0.05;

const guardHz = (brightness: number, highCutHz: number) =>
  Math.min(highCutHz, GUARD_RANGE_HZ.min * (GUARD_RANGE_HZ.max / GUARD_RANGE_HZ.min) ** brightness);

/** The tonal events' waves (un-normalised, so levels are exact). */
function wave(context: BaseAudioContext, harmonics: readonly number[]): PeriodicWave {
  return new PeriodicWave(context, {
    real: new Float32Array(harmonics.length + 1),
    imag: Float32Array.from([0, ...harmonics]),
    disableNormalization: true,
  });
}
const GLINT_HARMONICS = [1, 0.12, 0.04];
const RESONANCE_HARMONICS = Array.from({ length: 6 }, (_, n) => 1 / (n + 1) ** 2);

/** An octave placement of `toneHz` inside `register`, chosen by `draw` ∈ [0, 1). */
function placeInRegister(toneHz: number, register: Range, draw: number): number {
  let lowest = toneHz;
  while (lowest / 2 >= register.min) lowest /= 2;
  while (lowest < register.min) lowest *= 2;
  const options: number[] = [];
  for (let f = lowest; f <= register.max; f *= 2) options.push(f);
  return options[Math.floor(draw * options.length)] ?? lowest;
}

/**
 * The event's whole envelope on `param`: a raised-cosine rise to `peak` over `attack`, then an
 * exponential fall to −60 dB over `decay` ending in exact silence. Returns the end time.
 */
function scheduleEnvelope(
  param: AudioParam,
  at: number,
  attack: number,
  decay: number,
  peak: number,
): number {
  const rise = Float32Array.from(
    { length: ATTACK_POINTS },
    (_, i) => (peak * (1 - Math.cos((Math.PI * i) / (ATTACK_POINTS - 1)))) / 2,
  );
  const fall = Float32Array.from({ length: DECAY_POINTS }, (_, i) =>
    i === DECAY_POINTS - 1 ? 0 : peak * DECAY_FLOOR ** (i / (DECAY_POINTS - 2)),
  );
  param.setValueAtTime(0, at);
  param.setValueCurveAtTime(rise, at, attack);
  param.setValueCurveAtTime(fall, at + attack, decay);
  return at + attack + decay;
}

interface Controls {
  brightness: number;
  width: number;
}

interface TextureBloomControls {
  setBrightness(brightness: number, smoothingSeconds: number): void;
  setWidth(width: number): void;
  stats(): EventStats;
}

interface LiveEvent {
  readonly slot: number;
  /** Context time the event begins. */
  readonly at: number;
  readonly tonal: boolean;
  /** Context time the event is silent and its source stops (sooner if its Bloom is released). */
  endsAt: number;
  /** Its envelope's own end, restored if a released Bloom is revived. */
  readonly naturalEnd: number;
  readonly source: AudioScheduledSourceNode;
  readonly nodes: readonly AudioNode[];
}

function buildBloom(
  { context, random, director, modulation, quality }: LayerContext,
  soundscape: Soundscape,
  initial: Controls,
  grainNoise: () => AudioBuffer,
  { envelope, startAt }: BloomShell,
): BloomGraph<TextureBloomControls> {
  const nodes: AudioNode[] = [];
  const { highCutHz } = soundscape.frequency;
  const { stereoWidth } = soundscape.modulation;
  let width = initial.width;

  const guard = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: guardHz(initial.brightness, highCutHz),
    Q: MAX_SHELVING_Q_DB,
  });
  const level = new GainNode(context, { gain: OUTPUT_GAIN });
  guard.connect(level).connect(envelope.node);
  nodes.push(guard, level);
  const swell = modulation.signal(
    SWELL_ROUTE.map(({ source, depth }) => ({ source, depth: depth * OUTPUT_GAIN })),
    1,
  );
  swell.output.connect(level.gain);
  nodes.push(...swell.nodes);

  // The fixed summing chain (no node with more than two inputs, see mix.ts).
  const slots = Array.from({ length: MAX_EVENTS }, () => new GainNode(context));
  for (let k = 1; k < slots.length; k++) slots[k - 1]?.connect(slots[k] as GainNode);
  slots[slots.length - 1]?.connect(guard);
  nodes.push(...slots);

  const waves: Partial<Record<TextureEventKind, PeriodicWave>> = {
    glint: wave(context, GLINT_HARMONICS),
    resonance: wave(context, RESONANCE_HARMONICS),
  };
  /** The event most recently placed in each slot (it may have ended since). */
  const occupants: (LiveEvent | null)[] = new Array<LiveEvent | null>(MAX_EVENTS).fill(null);
  /** Events whose sources haven't ended. */
  const live = new Set<LiveEvent>();
  let releasedAt = Infinity;

  /** Disconnect an event's nodes; at its `ended` event, or sooner once it is past its end. */
  function release(event: LiveEvent): void {
    if (!live.delete(event)) return;
    event.source.disconnect();
    for (const node of event.nodes) node.disconnect();
  }

  function play(cue: TextureCue): void {
    // `ended` arrives on the main thread some time after a source stops; don't wait for it.
    for (const event of live) if (event.endsAt <= context.currentTime) release(event);
    if (cue.at < startAt || cue.at >= releasedAt) return;
    const spec = KINDS[cue.kind];
    // Caps by planned end times, not `ended` events: the same cues, the same events.
    const sounding = occupants.filter((event) => event && event.endsAt > cue.at);
    // The quality tier may allow fewer (never more) than the Layer is built for.
    const limits = quality();
    if (sounding.length >= Math.min(MAX_EVENTS, limits.events)) return;
    const tonalCap = Math.min(MAX_TONAL_EVENTS, limits.tonalEvents);
    if (spec.tonal && sounding.filter((event) => event?.tonal).length >= tonalCap) return;
    const slot = occupants.findIndex((event) => !event || event.endsAt <= cue.at);

    const draw = random.fork(`event-${cue.index}`);
    const frequencyHz = placeInRegister(cue.toneHz, spec.registerHz, draw.next());
    const attack = draw.range(spec.attackSeconds.min, spec.attackSeconds.max);
    const decay = draw.range(spec.decaySeconds.min, spec.decaySeconds.max);
    const peak = spec.level * 10 ** (draw.range(LEVEL_DB.min, LEVEL_DB.max) / 20);
    const pan = draw.range(-1, 1) * spec.pan * stereoWidth * width;

    const eventNodes: AudioNode[] = [];
    let source: AudioScheduledSourceNode;
    let head: AudioNode;
    if (spec.tonal) {
      const oscillator = new OscillatorNode(context, {
        frequency: frequencyHz,
        periodicWave: waves[cue.kind] as PeriodicWave,
      });
      source = head = oscillator;
    } else {
      const noise = grainNoise();
      const longest = spec.attackSeconds.max + spec.decaySeconds.max;
      const offset = draw.range(0, Math.max(0, noise.duration - longest));
      const buffer = new AudioBufferSourceNode(context, { buffer: noise });
      const low = new BiquadFilterNode(context, {
        type: 'bandpass',
        frequency: frequencyHz,
        Q: bandpassQ(1),
      });
      const high = new BiquadFilterNode(context, {
        type: 'bandpass',
        frequency: frequencyHz,
        Q: bandpassQ(1),
      });
      buffer.connect(low).connect(high);
      eventNodes.push(low, high);
      source = buffer;
      head = high;
      buffer.start(cue.at, offset);
    }
    const eventEnvelope = new GainNode(context, { gain: 0 });
    const panner = new StereoPannerNode(context, { pan });
    head
      .connect(eventEnvelope)
      .connect(panner)
      .connect(slots[slot] as GainNode);
    eventNodes.push(eventEnvelope, panner);
    const naturalEnd = scheduleEnvelope(eventEnvelope.gain, cue.at, attack, decay, peak);
    if (source instanceof OscillatorNode) source.start(cue.at);
    source.stop(naturalEnd);
    const event: LiveEvent = {
      slot,
      at: cue.at,
      tonal: spec.tonal,
      endsAt: naturalEnd,
      naturalEnd,
      source,
      nodes: eventNodes,
    };
    source.onended = () => release(event);
    live.add(event);
    occupants[slot] = event;
  }

  for (const cue of director.upcomingCues(startAt - 1e-9)) play(cue);
  let unsubscribe = director.subscribeCues(play);
  // The Bloom's lifetime stand-in: the events are this Layer's real sources.
  const lifetime = new ConstantSourceNode(context, { offset: 0 });
  lifetime.addEventListener('ended', () => unsubscribe());

  return {
    sources: [lifetime],
    onRelease(silentAt) {
      // No new events for a Bloom on its way out, and none outlive its silence. Events cued
      // but not yet begun never begin: in a cross-fade the new Bloom plays those cues, so
      // none sounds twice.
      releasedAt = context.currentTime;
      unsubscribe();
      for (const event of live) {
        event.endsAt = event.at > context.currentTime ? event.at : Math.min(event.endsAt, silentAt);
        event.source.stop(event.endsAt);
      }
    },
    onRevive() {
      // Events carry on to their own ends, as the Bloom fades back in around them.
      releasedAt = Infinity;
      for (const event of live) {
        event.endsAt = event.naturalEnd;
        event.source.stop(event.naturalEnd);
      }
      unsubscribe = director.subscribeCues(play);
      for (const cue of director.upcomingCues(context.currentTime)) play(cue);
    },
    nodes,
    controls: {
      setBrightness(brightness, smoothingSeconds) {
        smoothTo(guard.frequency, guardHz(brightness, highCutHz), context, smoothingSeconds);
      },
      setWidth(next) {
        width = next;
      },
      stats() {
        const now = context.currentTime;
        const stats = { active: 0, scheduled: 0, nodes: 0 };
        for (const event of live) {
          if (event.at > now) stats.scheduled++;
          else if (event.endsAt > now) stats.active++;
          stats.nodes += event.nodes.length + 1;
        }
        return stats;
      },
    },
  };
}

function createTexture(layerContext: LayerContext): Layer<TextureParameter> {
  const { context } = layerContext;
  const output = new GainNode(context);
  const controls: Controls = {
    brightness: PARAMETERS.brightness.default,
    width: PARAMETERS.width.default,
  };
  // One pink noise buffer for every grain, made on first use from this Layer's own stream.
  let noise: AudioBuffer | null = null;
  const grainNoise = () => {
    if (noise) return noise;
    const length = Math.round(GRAIN_NOISE_SECONDS * context.sampleRate);
    noise = new AudioBuffer({ length, sampleRate: context.sampleRate, numberOfChannels: 1 });
    const white = whiteNoise(Math.floor(layerContext.random.fork('grain-noise').next() * 2 ** 32));
    const pink = colourFilter('pink');
    const data = noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = pink(white());
    return noise;
  };
  const blooms = createBloomLifecycle(context, output, (shell) =>
    buildBloom(layerContext, layerContext.soundscape(), { ...controls }, grainNoise, shell),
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
        else bloom.setWidth(value);
      }
    },
    events() {
      const total = { active: 0, scheduled: 0, nodes: 0 };
      for (const { controls: bloom } of blooms.live) {
        const stats = bloom.stats();
        total.active += stats.active;
        total.scheduled += stats.scheduled;
        total.nodes += stats.nodes;
      }
      return total;
    },
  };
}

export const environmentalTextureLayer: LayerDefinition<TextureParameter> = {
  parameters: PARAMETERS,
  create: createTexture,
};
