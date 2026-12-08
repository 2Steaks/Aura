/**
 * Recorded sound, re-sequenced (ADR 0025, ADR 0026): a Soundscape's recorded sets, each played
 * on a lane of its own, any number at once, summed in beside the Layers after the space stage
 * (recordings carry their own room). Two kinds of lane:
 *
 * - **sequence**: phrases (composed music, a hydrophone's song, a long bed) one after another in
 *   an order the Seed chooses, none again within the last few, each cross-fading into the next on
 *   equal-power curves. The material is fixed; only its order is generated, so nothing loops.
 * - **events**: one-shots (pops, calls, drops) at random times, a Poisson process at a rate within
 *   the lane's range, each with its own pitch, level and place in the stereo field, never the
 *   same one again within the last few, at most a few sounding at once.
 *
 *   recording → envelope → release → (pan) ─┐
 *   … per lane …                            ├→ lane level → output
 *
 * A release gain per sound fades what is sounding when the lane stops or goes, so a lane's level
 * gain only ever carries its level. The engine never fetches (architecture §2): the app decodes
 * the files and hands the bank in (`setBank`); until a lane's set arrives it is silent.
 */
import { afterAudioTime } from '../audio-clock.ts';
import { CONTROL_TICK_SECONDS, type ControlClock } from '../clock/control-clock.ts';
import { levelToGain, smoothGainTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import manifest from './recorded-sets.json';

/** A lane that plays a set's phrases in a seeded order, cross-fading. */
export interface SequenceLane {
  readonly set: string;
  readonly mode: 'sequence';
  /** 0–1 through the level taper. */
  readonly level: number;
}

/** A lane that scatters a set's one-shots in time, pitch, level and place. */
export interface EventsLane {
  readonly set: string;
  readonly mode: 'events';
  readonly level: number;
  /** How many a minute, on average: each gap draws a rate within this range. */
  readonly perMinute: readonly [number, number];
  /** Each one's pitch, by playback rate (so also its length), semitones. Default none. */
  readonly pitchSemitones?: readonly [number, number];
  /** Each one's level, dB. Default ±2. */
  readonly gainDb?: readonly [number, number];
  /** How far from the centre each may be placed, 0–1. Default 0.6. */
  readonly pan?: number;
  /** At most this many sound at once; one due while it is full is skipped. Default 3. */
  readonly maxVoices?: number;
}

export type RecordedLane = SequenceLane | EventsLane;

/** Decoded sounds by set id. */
export type RecordedBank = ReadonlyMap<string, readonly AudioBuffer[]>;

/** A set as its manifest lists it (`recorded-sets.json`, written by soundscape-skills' `tools/aura/recorded/`). */
export interface RecordedSet {
  /** What it holds, which says the lane it is for. */
  readonly kind: 'phrases' | 'one-shots' | 'bed';
  /** Tonal material's key, Hz: a Preset playing it roots its harmony here. */
  readonly rootHz?: number;
  /** Each file, relative to the app's base URL, e.g. `recorded/<set>/03.mp3`. */
  readonly files: readonly string[];
  /** The licence of the material (CC0-1.0, public domain, CC-BY-4.0, ...). */
  readonly licence: string;
  /** The credit a CC BY set must show; absent where none is needed. */
  readonly credit?: string;
}

/** Every recorded set the app ships, by id. */
export const RECORDED_SETS = manifest.sets as unknown as Readonly<Record<string, RecordedSet>>;

/** A sequence lane's phrases fade in and out over this, overlapping the next by as much. */
export const SEQUENCE_CROSSFADE_SECONDS = 6;
/** A sound is never chosen again while it is among the last this many (or all but one). */
export const NO_REPEAT_WINDOW = 3;
/** The first sound starts this long after the lane can play. */
const START_DELAY_SECONDS = 0.1;
/** Sounds are scheduled at least this far ahead: two ticks, plus one for a late tick. */
const HORIZON_SECONDS = 2 * CONTROL_TICK_SECONDS + 1;
/** Every one-shot fades in and out over at least this, so a cut never clicks. */
const ONE_SHOT_EDGE_SECONDS = 0.005;
const DEFAULTS = { gainDb: [-2, 2] as const, pan: 0.6, maxVoices: 3 };
const CURVE_POINTS = 64;

const RISE = Float32Array.from({ length: CURVE_POINTS }, (_, i) =>
  Math.sin((Math.PI / 2) * (i / (CURVE_POINTS - 1))),
);
const FALL = Float32Array.from(RISE).reverse();

export interface LaneState {
  readonly set: string;
  readonly mode: RecordedLane['mode'];
  /** Indices of the sounds scheduled so far, in order. */
  readonly played: readonly number[];
}

export interface RecordedState {
  readonly lanes: readonly LaneState[];
}

export interface RecordedBus {
  readonly output: AudioNode;
  setBank(bank: RecordedBank): void;
  /** The playing Soundscape's lanes, gliding levels and handing over over `seconds`. */
  setLanes(lanes: readonly RecordedLane[], seconds: number): void;
  start(): void;
  stop(fadeSeconds: number): void;
  dispose(fadeSeconds: number): void;
  state(): RecordedState;
}

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly release: GainNode;
  readonly startsAt: number;
  readonly endsAt: number;
}

interface Lane {
  spec: RecordedLane;
  readonly output: GainNode;
  readonly random: RandomSource;
  voices: Voice[];
  played: number[];
  nextAt: number | null;
}

const laneKey = (lane: RecordedLane) => `${lane.mode}:${lane.set}`;
const within = (random: RandomSource, [min, max]: readonly [number, number]) =>
  min + (max - min) * random.next();
const clampLevel = (level: number) =>
  Number.isFinite(level) ? Math.min(1, Math.max(0, level)) : 0;

export function createRecordedBus(
  context: BaseAudioContext,
  random: RandomSource,
  clock: ControlClock,
): RecordedBus {
  const output = new GainNode(context);
  let bank: RecordedBank = new Map();
  let lanes = new Map<string, Lane>();
  let playing = false;
  let disposed = false;

  /** A sound of `count` not among the lane's last few. */
  function choose(lane: Lane, count: number): number {
    const window = Math.min(NO_REPEAT_WINDOW, count - 1);
    const recent = new Set(lane.played.slice(Math.max(0, lane.played.length - window)));
    const open = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.has(i));
    return open[Math.floor(lane.random.next() * open.length)] ?? 0;
  }

  function voice(
    lane: Lane,
    buffer: AudioBuffer,
    at: number,
    shape: (gain: AudioParam, duration: number) => void,
    options: { rate?: number; gain?: number; pan?: number } = {},
  ): void {
    const rate = options.rate ?? 1;
    const duration = buffer.duration / rate;
    const envelope = new GainNode(context, { gain: 0 });
    const release = new GainNode(context, { gain: options.gain ?? 1 });
    const source = new AudioBufferSourceNode(context, { buffer, playbackRate: rate });
    const nodes: AudioNode[] = [source, envelope, release];
    source.connect(envelope).connect(release);
    if (options.pan !== undefined) {
      const panner = new StereoPannerNode(context, { pan: options.pan });
      release.connect(panner).connect(lane.output);
      nodes.push(panner);
    } else {
      release.connect(lane.output);
    }
    shape(envelope.gain, duration);
    source.start(at);
    source.stop(at + duration);
    const made: Voice = { source, release, startsAt: at, endsAt: at + duration };
    lane.voices.push(made);
    source.onended = () => {
      for (const node of nodes) node.disconnect();
      lane.voices = lane.voices.filter((each) => each !== made);
    };
  }

  function fillSequence(lane: Lane, set: readonly AudioBuffer[]): void {
    const now = context.currentTime;
    lane.nextAt ??= now + START_DELAY_SECONDS;
    while (lane.nextAt < now + HORIZON_SECONDS) {
      const index = choose(lane, set.length);
      const buffer = set[index];
      if (!buffer) return;
      lane.played.push(index);
      const at = Math.max(lane.nextAt, now);
      const fade = Math.min(SEQUENCE_CROSSFADE_SECONDS, buffer.duration / 3);
      voice(lane, buffer, at, (gain, duration) => {
        gain.setValueCurveAtTime(RISE, at, fade);
        gain.setValueCurveAtTime(FALL, at + duration - fade, fade);
      });
      lane.nextAt = at + buffer.duration - fade;
    }
  }

  function fillEvents(lane: Lane, spec: EventsLane, set: readonly AudioBuffer[]): void {
    const now = context.currentTime;
    const gap = () => {
      const rate = Math.max(1e-3, within(lane.random, spec.perMinute));
      return (-Math.log(1 - lane.random.next()) * 60) / rate;
    };
    lane.nextAt ??= now + START_DELAY_SECONDS + gap();
    while (lane.nextAt < now + HORIZON_SECONDS) {
      const at = Math.max(lane.nextAt, now);
      lane.nextAt = at + gap();
      const sounding = lane.voices.filter((each) => each.startsAt <= at && at < each.endsAt);
      if (sounding.length >= (spec.maxVoices ?? DEFAULTS.maxVoices)) continue;
      const index = choose(lane, set.length);
      const buffer = set[index];
      if (!buffer) return;
      lane.played.push(index);
      const rate = 2 ** (within(lane.random, spec.pitchSemitones ?? [0, 0]) / 12);
      const gain = 10 ** (within(lane.random, spec.gainDb ?? DEFAULTS.gainDb) / 20);
      const reach = Math.min(1, Math.max(0, spec.pan ?? DEFAULTS.pan));
      const pan = reach * (2 * lane.random.next() - 1);
      voice(
        lane,
        buffer,
        at,
        (param, duration) => {
          const edge = Math.min(ONE_SHOT_EDGE_SECONDS, duration / 4);
          param.setValueAtTime(0, at);
          param.linearRampToValueAtTime(1, at + edge);
          param.setValueAtTime(1, at + duration - edge);
          param.linearRampToValueAtTime(0, at + duration);
        },
        { rate, gain, pan },
      );
    }
  }

  /** Keep every lane scheduled up to the horizon while there is something to play. */
  function fill(): void {
    if (!playing || disposed) return;
    for (const lane of lanes.values()) {
      const set = bank.get(lane.spec.set) ?? [];
      if (set.length === 0) continue;
      if (lane.spec.mode === 'sequence') fillSequence(lane, set);
      else fillEvents(lane, lane.spec, set);
    }
  }

  /** Fade every sound of a lane out over `seconds`, then stop it. */
  function releaseLane(lane: Lane, seconds: number): void {
    const ending = lane.voices;
    lane.voices = [];
    lane.nextAt = null;
    const at = context.currentTime + seconds;
    for (const { source, release, endsAt } of ending) {
      smoothGainTo(release.gain, 0, context, seconds);
      if (endsAt > at) source.stop(at);
    }
  }

  function makeLane(spec: RecordedLane, delay: number): Lane {
    const lane: Lane = {
      spec,
      output: new GainNode(context, { gain: playing ? levelToGain(clampLevel(spec.level)) : 0 }),
      random: random.fork(laneKey(spec)),
      voices: [],
      played: [],
      nextAt: playing ? context.currentTime + delay : null,
    };
    lane.output.connect(output);
    return lane;
  }

  clock.every(fill);

  return {
    output,
    setBank(next) {
      if (disposed) return;
      bank = next;
      fill();
    },
    setLanes(next, seconds) {
      if (disposed) return;
      const glide = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
      const kept = new Map<string, Lane>();
      for (const spec of next) {
        const key = laneKey(spec);
        const existing = lanes.get(key);
        if (existing) {
          existing.spec = spec;
          if (playing) {
            smoothGainTo(existing.output.gain, levelToGain(clampLevel(spec.level)), context, glide);
          }
          kept.set(key, existing);
        } else {
          // A new lane starts as the old ones finish fading.
          kept.set(key, makeLane(spec, glide > 0 ? glide : START_DELAY_SECONDS));
        }
      }
      for (const [key, lane] of lanes) {
        if (kept.has(key)) continue;
        releaseLane(lane, glide);
        afterAudioTime(context, glide + 0.05, () => lane.output.disconnect());
      }
      lanes = kept;
      fill();
    },
    start() {
      if (disposed || playing) return;
      playing = true;
      for (const lane of lanes.values()) {
        smoothGainTo(lane.output.gain, levelToGain(clampLevel(lane.spec.level)), context, 0);
      }
      fill();
    },
    stop(fadeSeconds) {
      if (disposed || !playing) return;
      playing = false;
      for (const lane of lanes.values()) releaseLane(lane, fadeSeconds);
    },
    dispose(fadeSeconds) {
      if (disposed) return;
      if (playing) {
        playing = false;
        for (const lane of lanes.values()) releaseLane(lane, fadeSeconds);
      }
      disposed = true;
      afterAudioTime(context, fadeSeconds, () => output.disconnect());
    },
    state() {
      return {
        lanes: [...lanes.values()].map(({ spec, played }) => ({
          set: spec.set,
          mode: spec.mode,
          played: [...played],
        })),
      };
    },
  };
}
