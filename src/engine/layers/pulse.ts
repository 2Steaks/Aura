/**
 * Pulse (ADR 0019): the one Layer allowed to be rhythmic. A steady, soft beat in one of a few
 * Styles, each a one-bar pattern of synthesised voices on a sixteenth-note grid and a tempo range.
 *
 * | Style       | Voices                                         | Tempo       |
 * | ----------- | ---------------------------------------------- | ----------- |
 * | `heartbeat` | a low thump and a softer one a sixteenth later  | 52–72 BPM   |
 * | `soft`      | a rounded tone on the root, octave and fifth   | 60–90 BPM   |
 * | `minimal`   | a soft kick, shaker on the off-beats, a tick   | 100–124 BPM |
 *
 * | Voice    | Source                                   | Register / band  | Attack    | Decay        |
 * | -------- | ---------------------------------------- | ---------------- | --------- | ------------ |
 * | `thump`  | sine, gliding down from 1.6× its pitch    | root in 45–90 Hz | 4–6 ms    | 0.22–0.32 s  |
 * | `kick`   | sine, gliding down from 2.5× its pitch    | root in 45–90 Hz | 3–5 ms    | 0.28–0.4 s   |
 * | `tone`   | soft wave (3 harmonics)                  | 160–330 Hz       | 8–14 ms   | 0.6–1.2 s    |
 * | `shaker` | white noise, high-passed                 | 3–6 kHz          | 6–10 ms   | 60–110 ms    |
 * | `tick`   | white noise, band-passed (Q 2)           | 2.2–2.8 kHz      | 5–7 ms    | 25–45 ms     |
 *
 * The tempo holds exactly; each hit's level, tone and pan vary within small ranges, drawn per
 * step from the Layer's seeded stream, so no two bars are sample-identical. Some hits only sound
 * on some bars (`chance`). Every envelope rises on a raised cosine and falls to exact silence
 * (`event-shapes.ts`), so a hit is a soft transient, never a click.
 *
 *   hit voice → hit envelope → panner → slot k of a fixed summing chain → guard low-pass
 *   (brightness) → level → fade envelope → output
 *
 * Timing (ADR 0007): steps sit on a grid anchored at the Bloom's start and are scheduled up to
 * `HORIZON_SECONDS` ahead on each control-clock tick. A tempo or Style change re-plans the steps
 * not yet begun from the last one begun, so it is heard within a beat and the grid never
 * stumbles. The Pulse has no cross-fade (`transition`): two Blooms beating at once would flam.
 * It follows a new Soundscape from its next hit instead (root, high cut, width).
 */
import { whiteNoise } from '../noise/colours.ts';
import { bandpassQ, MAX_SHELVING_Q_DB } from '../params/filter-limits.ts';
import { smoothTo, type ParameterDefinition } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import { createBloomLifecycle, type BloomGraph, type BloomShell } from './bloom.ts';
import { placeInRegister, scheduleEnvelope } from './event-shapes.ts';
import type { EventStats, Layer, LayerContext, LayerDefinition } from './layer.ts';
import {
  BEAT_KITS,
  keyHz,
  layerFor,
  samplesFor,
  type BeatKit,
  type BeatSample,
} from '../pulse/beat-bank.ts';

export type PulseParameter = 'style' | 'tempo' | 'brightness' | 'kit';

export const PULSE_STYLES = ['heartbeat', 'soft', 'minimal'] as const;
export type PulseStyle = (typeof PULSE_STYLES)[number];

const PARAMETERS: Record<PulseParameter, ParameterDefinition> = {
  /** Which Style, as an index into `PULSE_STYLES`; heard from the next step. */
  style: { unit: 'choice', min: 0, max: PULSE_STYLES.length - 1, default: 0, smoothingSeconds: 0 },
  /** 0–1 through the Style's own tempo range; heard from the next step. */
  tempo: { unit: 'ratio', min: 0, max: 1, default: 0.5, smoothingSeconds: 0 },
  /** The guard low-pass, 0–1 mapped exponentially onto `GUARD_RANGE_HZ`. */
  brightness: { unit: 'ratio', min: 0, max: 1, default: 0.5, smoothingSeconds: 2 },
  /**
   * Which recorded hits the drums play (ADR 0021), as an index into `BEAT_KITS`: hand
   * percussion (`acoustic`) or a drum machine (`machine`). The tone is the marimba in both.
   * Heard from the next step. Set by sound design (Deep Focus: the machine), not by the listener.
   */
  kit: { unit: 'choice', min: 0, max: BEAT_KITS.length - 1, default: 0, smoothingSeconds: 0 },
};

type Voice = 'thump' | 'kick' | 'tone' | 'shaker' | 'tick';

/** Which tone of the Session's key a tonal hit plays: a ratio to the root. */
const ROOT = 1;
const FIFTH = 3 / 2;
const OCTAVE = 2;

interface Hit {
  /** Sixteenth within the bar, 0–15. */
  readonly step: number;
  readonly voice: Voice;
  /** Peak, relative to the voice's own level. */
  readonly level: number;
  /** How likely the hit is to sound on a given bar (1 when absent). */
  readonly chance?: number;
  /** For `tone`: the ratio to the root it plays. */
  readonly ratio?: number;
}

interface StyleSpec {
  readonly bpm: Range;
  readonly pattern: readonly Hit[];
}

const beats = (voice: Voice, levels: readonly number[], offset = 0): Hit[] =>
  levels.map((level, beat) => ({ step: beat * 4 + offset, voice, level }));

export const STYLES: Record<PulseStyle, StyleSpec> = {
  heartbeat: {
    bpm: { min: 52, max: 72 },
    pattern: [
      ...beats('thump', [1, 0.92, 0.96, 0.9]),
      ...beats('thump', [0.5, 0.46, 0.48, 0.45], 1),
    ],
  },
  soft: {
    bpm: { min: 60, max: 90 },
    pattern: [
      { step: 0, voice: 'tone', level: 1, ratio: ROOT },
      { step: 4, voice: 'tone', level: 0.62, ratio: OCTAVE },
      { step: 8, voice: 'tone', level: 0.8, ratio: FIFTH },
      { step: 12, voice: 'tone', level: 0.62, ratio: OCTAVE },
      // A soft off-beat on some bars only, so the pattern breathes.
      { step: 14, voice: 'tone', level: 0.32, ratio: FIFTH, chance: 0.3 },
    ],
  },
  minimal: {
    bpm: { min: 100, max: 124 },
    pattern: [
      ...beats('kick', [1, 0.86, 0.94, 0.86]),
      ...beats('shaker', [0.7, 0.66, 0.7, 0.66], 2),
      ...[1, 3, 5, 7, 9, 11, 13, 15].map((step) => ({
        step,
        voice: 'shaker' as const,
        level: 0.3,
        chance: 0.35,
      })),
      { step: 15, voice: 'tick', level: 0.55, chance: 0.5 },
      { step: 7, voice: 'tick', level: 0.4, chance: 0.25 },
    ],
  },
};

interface VoiceSpec {
  readonly attackSeconds: Range;
  readonly decaySeconds: Range;
  /** Peak level before the Layer's output gain. */
  readonly level: number;
  /** Largest |pan| at the Soundscape's full stereo width. */
  readonly pan: number;
  /** True if the hit sounds an oscillator (counted against `MAX_TONAL_HITS`). */
  readonly tonal: boolean;
}

const VOICES: Record<Voice, VoiceSpec> = {
  thump: {
    attackSeconds: { min: 0.004, max: 0.006 },
    decaySeconds: { min: 0.22, max: 0.32 },
    level: 0.9,
    pan: 0,
    tonal: true,
  },
  kick: {
    attackSeconds: { min: 0.003, max: 0.005 },
    decaySeconds: { min: 0.28, max: 0.4 },
    level: 0.9,
    pan: 0,
    tonal: true,
  },
  tone: {
    attackSeconds: { min: 0.008, max: 0.014 },
    decaySeconds: { min: 0.6, max: 1.2 },
    level: 0.45,
    pan: 0.15,
    tonal: true,
  },
  shaker: {
    attackSeconds: { min: 0.006, max: 0.01 },
    decaySeconds: { min: 0.06, max: 0.11 },
    // High-passed white noise loses most of its energy.
    level: 0.5,
    pan: 0.35,
    tonal: false,
  },
  tick: {
    attackSeconds: { min: 0.005, max: 0.007 },
    decaySeconds: { min: 0.025, max: 0.045 },
    // Narrow-band noise is quiet.
    level: 1.2,
    pan: 0.25,
    tonal: false,
  },
};

/** The low voices' register: the Session's root moved into it by octaves. */
const LOW_REGISTER_HZ: Range = { min: 45, max: 90 };
/** The tone's register for the root; the octave and fifth sit above it. */
const TONE_REGISTER_HZ: Range = { min: 160, max: 330 };
/** How far the low voices glide down into their pitch, and how fast. */
const THUMP_GLIDE = { from: 1.6, seconds: 0.04 };
const KICK_GLIDE = { from: 2.5, seconds: 0.06 };
const SHAKER_BAND_HZ: Range = { min: 3000, max: 6000 };
const TICK_BAND_HZ: Range = { min: 2200, max: 2800 };
/** Each hit's peak varies within this many dB below its pattern level. */
const LEVEL_DB: Range = { min: -2.5, max: 0 };
/** Hits sounding at once, and of those, hits sounding an oscillator. */
export const MAX_HITS = 8;
export const MAX_TONAL_HITS = 3;
/** Steps are scheduled this far ahead: beyond one control-clock tick, with room to spare. */
export const HORIZON_SECONDS = 4;
/**
 * A re-plan keeps steps starting within this long: they may already be in the audio thread's
 * hands. Short enough that a change is heard on the next beat at any tempo.
 */
const REPLAN_MARGIN_SECONDS = 0.05;
/** The shaker and tick read from one shared white-noise buffer, at random offsets. */
const NOISE_SECONDS = 2;
/** Brightness 0 → 1 sweeps the guard low-pass between these (capped at the Soundscape's high cut). */
const GUARD_RANGE_HZ: Range = { min: 1200, max: 7000 };
/**
 * Sets the Layer's level before the master bus (architecture §5.1): a beat felt under the bed,
 * never on top of it. Measured: development status, "Pulse".
 */
const OUTPUT_GAIN = 0.12;
const STEPS_PER_BAR = 16;
const STEPS_PER_BEAT = 4;

const guardHz = (brightness: number, highCutHz: number) =>
  Math.min(highCutHz, GUARD_RANGE_HZ.min * (GUARD_RANGE_HZ.max / GUARD_RANGE_HZ.min) ** brightness);

const styleAt = (value: number): PulseStyle =>
  PULSE_STYLES[Math.round(value)] ?? (PULSE_STYLES[0] as PulseStyle);

/** Seconds per sixteenth for a Style at a tempo position. */
export function stepSeconds(style: PulseStyle, tempo: number): number {
  const { bpm } = STYLES[style];
  return 60 / (bpm.min + (bpm.max - bpm.min) * tempo) / STEPS_PER_BEAT;
}

const TONE_HARMONICS = [1, 0.22, 0.05];

/**
 * A recorded hit's gain for its voice and kit, on files normalised to a −1 dBFS peak: each Style
 * as loud recorded as synthesised (`pulse.test.ts`, "recorded hits").
 */
const SAMPLE_GAIN: Readonly<Record<`${Voice}-${BeatKit}`, number>> = {
  'thump-acoustic': 1.259,
  'thump-machine': 0.38,
  'kick-acoustic': 1.429,
  'kick-machine': 0.363,
  'tone-acoustic': 0.912,
  'tone-machine': 0.912,
  'shaker-acoustic': 1.429,
  'shaker-machine': 0.363,
  'tick-acoustic': 1.429,
  'tick-machine': 0.363,
};
/** A recorded hit's playback rate varies this much, so repeats never match sample for sample. */
const SAMPLE_RATE_SPREAD = 0.015;
/** The heartbeat's softer second thump plays this much slower: a little lower, as a heart's does. */
const SECOND_THUMP_RATE = 0.97;

const kitAt = (value: number): BeatKit => BEAT_KITS[Math.round(value)] ?? 'acoustic';

/** The recorded hit nearest a strength and, for the tone, a pitch. */
function pickSample(samples: readonly BeatSample[], level: number, targetHz?: number): BeatSample {
  const layer = layerFor(
    level,
    samples.map((sample) => sample.layer),
  );
  const ofLayer = samples.filter((sample) => sample.layer === layer);
  const pool = ofLayer.length > 0 ? ofLayer : samples;
  if (targetHz === undefined) return pool[0] as BeatSample;
  const distance = (sample: BeatSample) => Math.abs(Math.log2(targetHz / keyHz(sample.key)));
  return pool.reduce((best, sample) => (distance(sample) < distance(best) ? sample : best));
}

interface Controls {
  style: number;
  tempo: number;
  brightness: number;
  kit: number;
}

interface PulseBloomControls {
  /** Schedule steps up to the horizon. */
  extend(): void;
  /** The Layer was muted (no hits from now on) or unmuted (the grid picks up again). */
  setAudible(audible: boolean): void;
  /** Re-plan the steps not yet begun after a Style or tempo change. */
  replan(): void;
  setBrightness(brightness: number, smoothingSeconds: number): void;
  stats(): EventStats;
}

interface LiveHit {
  readonly step: number;
  readonly at: number;
  readonly tonal: boolean;
  endsAt: number;
  readonly naturalEnd: number;
  readonly source: AudioScheduledSourceNode;
  readonly nodes: readonly AudioNode[];
}

function buildBloom(
  { context, random, harmony, soundscape, beatSamples }: LayerContext,
  controls: Controls,
  audible: () => boolean,
  noise: () => AudioBuffer,
  { envelope, startAt }: BloomShell,
): BloomGraph<PulseBloomControls> {
  const nodes: AudioNode[] = [];
  const guard = new BiquadFilterNode(context, {
    type: 'lowpass',
    frequency: guardHz(controls.brightness, soundscape().frequency.highCutHz),
    Q: MAX_SHELVING_Q_DB,
  });
  const level = new GainNode(context, { gain: OUTPUT_GAIN });
  guard.connect(level).connect(envelope.node);
  nodes.push(guard, level);

  // The fixed summing chain (no node with more than two inputs, see mix.ts).
  const slots = Array.from({ length: MAX_HITS }, () => new GainNode(context));
  for (let k = 1; k < slots.length; k++) slots[k - 1]?.connect(slots[k] as GainNode);
  slots[slots.length - 1]?.connect(guard);
  nodes.push(...slots);

  const toneWave = new PeriodicWave(context, {
    real: new Float32Array(TONE_HARMONICS.length + 1),
    imag: Float32Array.from([0, ...TONE_HARMONICS]),
    disableNormalization: true,
  });

  /** The grid: step `anchorStep` falls at `anchorAt`, then one every `step` seconds. */
  let anchorAt = startAt;
  let anchorStep = 0;
  let step = stepSeconds(styleAt(controls.style), controls.tempo);
  /** The next step not yet scheduled. */
  let nextStep = 0;
  let releasedAt = Infinity;
  const timeOf = (index: number) => anchorAt + (index - anchorStep) * step;

  const occupants: (LiveHit | null)[] = new Array<LiveHit | null>(MAX_HITS).fill(null);
  const live = new Set<LiveHit>();

  function release(hit: LiveHit): void {
    if (!live.delete(hit)) return;
    hit.source.disconnect();
    for (const node of hit.nodes) node.disconnect();
  }

  function play(index: number, at: number, hit: Hit, hitIndex: number): void {
    const draw: RandomSource = random.fork(`step-${index}-${hitIndex}`);
    if (draw.next() >= (hit.chance ?? 1)) return;
    const spec = VOICES[hit.voice];
    const sounding = occupants.filter((each) => each && each.endsAt > at);
    // A beat can't thin out under a lower quality tier the way texture does: a missing hit
    // is heard. The caps are fixed and small instead.
    if (sounding.length >= MAX_HITS) return;
    if (spec.tonal && sounding.filter((each) => each?.tonal).length >= MAX_TONAL_HITS) return;
    const slot = occupants.findIndex((each) => !each || each.endsAt <= at);

    const attack = draw.range(spec.attackSeconds.min, spec.attackSeconds.max);
    const decay = draw.range(spec.decaySeconds.min, spec.decaySeconds.max);
    const peak = spec.level * hit.level * 10 ** (draw.range(LEVEL_DB.min, LEVEL_DB.max) / 20);
    const pan = draw.range(-1, 1) * spec.pan * soundscape().modulation.stereoWidth;
    const rootHz = harmony.rootHz;

    const hitNodes: AudioNode[] = [];
    const recorded = samplesFor(beatSamples(), hit.voice, kitAt(controls.kit));
    if (recorded.length > 0) {
      // A recorded hit (ADR 0021): its own attack and decay, at its level, place and pitch.
      const kit = kitAt(controls.kit);
      const toneHz =
        hit.voice === 'tone'
          ? placeInRegister(rootHz, TONE_REGISTER_HZ, 0) * (hit.ratio ?? ROOT)
          : undefined;
      const sample = pickSample(recorded, hit.level, toneHz);
      const spread = 1 + draw.range(-SAMPLE_RATE_SPREAD, SAMPLE_RATE_SPREAD);
      const rate =
        toneHz !== undefined
          ? toneHz / keyHz(sample.key)
          : (hit.voice === 'thump' && hit.level < 0.6 ? SECOND_THUMP_RATE : 1) * spread;
      const player = new AudioBufferSourceNode(context, {
        buffer: sample.buffer,
        playbackRate: rate,
      });
      const gain = new GainNode(context, { gain: peak * SAMPLE_GAIN[`${hit.voice}-${kit}`] });
      const panner = new StereoPannerNode(context, { pan });
      player
        .connect(gain)
        .connect(panner)
        .connect(slots[slot] as GainNode);
      hitNodes.push(gain, panner);
      const naturalEnd = at + (sample.buffer.duration - sample.offset) / rate;
      player.start(at, sample.offset);
      player.stop(naturalEnd);
      const entry: LiveHit = {
        step: index,
        at,
        tonal: false,
        endsAt: naturalEnd,
        naturalEnd,
        source: player,
        nodes: hitNodes,
      };
      player.onended = () => release(entry);
      live.add(entry);
      occupants[slot] = entry;
      return;
    }
    let source: AudioScheduledSourceNode;
    let head: AudioNode;
    if (hit.voice === 'thump' || hit.voice === 'kick') {
      const glide = hit.voice === 'thump' ? THUMP_GLIDE : KICK_GLIDE;
      // The softer second thump sits a little lower, as a heartbeat's does.
      const pitch = placeInRegister(rootHz, LOW_REGISTER_HZ, 0) * (hit.level < 0.6 ? 0.94 : 1);
      const oscillator = new OscillatorNode(context, { frequency: pitch * glide.from });
      oscillator.frequency.setValueAtTime(pitch * glide.from, at);
      oscillator.frequency.exponentialRampToValueAtTime(pitch, at + glide.seconds);
      source = head = oscillator;
    } else if (hit.voice === 'tone') {
      const base = placeInRegister(rootHz, TONE_REGISTER_HZ, 0);
      source = head = new OscillatorNode(context, {
        frequency: base * (hit.ratio ?? ROOT),
        periodicWave: toneWave,
      });
    } else {
      const buffer = noise();
      const longest = spec.attackSeconds.max + spec.decaySeconds.max;
      const player = new AudioBufferSourceNode(context, { buffer });
      const band = hit.voice === 'shaker' ? SHAKER_BAND_HZ : TICK_BAND_HZ;
      const filter = new BiquadFilterNode(context, {
        type: hit.voice === 'shaker' ? 'highpass' : 'bandpass',
        frequency: draw.range(band.min, band.max),
        Q: hit.voice === 'shaker' ? MAX_SHELVING_Q_DB : bandpassQ(2),
      });
      player.connect(filter);
      hitNodes.push(filter);
      source = player;
      head = filter;
      player.start(at, draw.range(0, Math.max(0, buffer.duration - longest)));
    }
    const hitEnvelope = new GainNode(context, { gain: 0 });
    const panner = new StereoPannerNode(context, { pan });
    head
      .connect(hitEnvelope)
      .connect(panner)
      .connect(slots[slot] as GainNode);
    hitNodes.push(hitEnvelope, panner);
    const naturalEnd = scheduleEnvelope(hitEnvelope.gain, at, attack, decay, peak);
    if (source instanceof OscillatorNode) source.start(at);
    source.stop(naturalEnd);
    const entry: LiveHit = {
      step: index,
      at,
      tonal: spec.tonal,
      endsAt: naturalEnd,
      naturalEnd,
      source,
      nodes: hitNodes,
    };
    source.onended = () => release(entry);
    live.add(entry);
    occupants[slot] = entry;
  }

  function extend(): void {
    const now = context.currentTime;
    // `ended` arrives some time after a source stops; don't wait for it.
    for (const hit of live) if (hit.endsAt <= now) release(hit);
    if (releasedAt !== Infinity || !audible()) return;
    const style = STYLES[styleAt(controls.style)];
    while (timeOf(nextStep) < now + HORIZON_SECONDS) {
      const index = nextStep++;
      const at = timeOf(index);
      if (at < now) continue;
      const position = index % STEPS_PER_BAR;
      style.pattern.forEach((hit, hitIndex) => {
        if (hit.step === position) play(index, at, hit, hitIndex);
      });
    }
  }

  /** Drop every hit not yet begun after `after`, so `extend` can schedule them afresh. */
  function cancelAfter(after: number): void {
    for (const hit of live) {
      if (hit.at > after) {
        hit.endsAt = hit.at;
        hit.source.stop(hit.at);
        release(hit);
        const slot = occupants.indexOf(hit);
        if (slot >= 0) occupants[slot] = null;
      }
    }
  }

  function replan(): void {
    const keepUntil = context.currentTime + REPLAN_MARGIN_SECONDS;
    // The last step already in hand: the new grid carries on from it.
    const kept = Math.min(
      nextStep - 1,
      Math.max(anchorStep, anchorStep + Math.floor((keepUntil - anchorAt) / step)),
    );
    if (kept >= anchorStep) {
      cancelAfter(timeOf(kept));
      anchorAt = timeOf(kept);
      anchorStep = kept;
      nextStep = kept + 1;
    } else {
      // Nothing begun yet: the Bloom's first step stays where it was.
      cancelAfter(anchorAt - 1e-9);
      nextStep = anchorStep;
    }
    step = stepSeconds(styleAt(controls.style), controls.tempo);
    extend();
  }

  /** Carry on from the grid's next step not yet in hand. */
  function resume(): void {
    // Hits after the margin were cancelled on the way out, so the grid starts again there.
    const from = context.currentTime + REPLAN_MARGIN_SECONDS;
    nextStep = Math.max(anchorStep, anchorStep + Math.floor((from - anchorAt) / step) + 1);
    extend();
  }

  extend();
  const lifetime = new ConstantSourceNode(context, { offset: 0 });

  return {
    sources: [lifetime],
    onRelease(silentAt) {
      // No new hits for a Bloom on its way out, and none outlive its silence.
      releasedAt = context.currentTime;
      for (const hit of live) {
        hit.endsAt = hit.at > context.currentTime ? hit.at : Math.min(hit.endsAt, silentAt);
        hit.source.stop(hit.endsAt);
      }
    },
    onRevive() {
      // Hits under way carry on; the grid picks up again at its next step.
      releasedAt = Infinity;
      const now = context.currentTime;
      for (const hit of live) {
        if (hit.at <= now) {
          hit.endsAt = hit.naturalEnd;
          hit.source.stop(hit.naturalEnd);
        }
      }
      resume();
    },
    nodes,
    controls: {
      extend,
      setAudible(next) {
        // Muted: hits already sounding ring out under the level's glide; none further begin.
        if (next) resume();
        else cancelAfter(context.currentTime + REPLAN_MARGIN_SECONDS);
      },
      replan,
      setBrightness(brightness, smoothingSeconds) {
        smoothTo(
          guard.frequency,
          guardHz(brightness, soundscape().frequency.highCutHz),
          context,
          smoothingSeconds,
        );
      },
      stats() {
        const now = context.currentTime;
        const stats = { active: 0, scheduled: 0, nodes: 0 };
        for (const hit of live) {
          if (hit.at > now) stats.scheduled++;
          else if (hit.endsAt > now) stats.active++;
          stats.nodes += hit.nodes.length + 1;
        }
        return stats;
      },
    },
  };
}

function createPulse(layerContext: LayerContext): Layer<PulseParameter> {
  const { context, clock } = layerContext;
  const output = new GainNode(context);
  const controls: Controls = {
    style: PARAMETERS.style.default,
    tempo: PARAMETERS.tempo.default,
    brightness: PARAMETERS.brightness.default,
    kit: PARAMETERS.kit.default,
  };
  let buffer: AudioBuffer | null = null;
  const noise = () => {
    if (buffer) return buffer;
    const length = Math.round(NOISE_SECONDS * context.sampleRate);
    buffer = new AudioBuffer({ length, sampleRate: context.sampleRate, numberOfChannels: 1 });
    const white = whiteNoise(Math.floor(layerContext.random.fork('noise').next() * 2 ** 32));
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = white();
    return buffer;
  };
  let audible = true;
  const blooms = createBloomLifecycle(context, output, (shell) =>
    buildBloom(layerContext, controls, () => audible, noise, shell),
  );
  // The Layer lives as long as the engine, so the tick needs no unsubscribe.
  clock.every(() => {
    for (const { controls: bloom } of blooms.live) bloom.extend();
  });

  return {
    output,
    start: blooms.start,
    stop: blooms.stop,
    dispose: blooms.dispose,
    activity: blooms.activity,
    levelChanged(level) {
      if (audible === level > 0) return;
      audible = level > 0;
      for (const { controls: bloom } of blooms.live) bloom.setAudible(audible);
    },
    setParameter(name, value, smoothingSeconds = PARAMETERS[name].smoothingSeconds) {
      const before = controls[name];
      controls[name] = name === 'style' || name === 'kit' ? Math.round(value) : value;
      if (controls[name] === before) return;
      for (const { controls: bloom } of blooms.live) {
        if (name === 'brightness') bloom.setBrightness(value, smoothingSeconds);
        else bloom.replan();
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

export const pulseLayer: LayerDefinition<PulseParameter> = {
  parameters: PARAMETERS,
  // Off unless a Preset or the listener asks for it, and kept out of the long delay, whose
  // non-tempo echoes would smear the rhythm (ADR 0019).
  defaultLevel: 0,
  defaultSends: { 'reverb-send': 0.3, 'delay-send': 0 },
  create: createPulse,
};
