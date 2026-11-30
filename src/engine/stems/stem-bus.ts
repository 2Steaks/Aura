/**
 * Recorded stems, re-sequenced (ADR 0023, ADR 0025): a Soundscape's composed phrases played
 * one after another in an order the Seed chooses, each cross-fading into the next on
 * equal-power curves, never the same phrase again within the last few. The music is written;
 * only its order is generated, so a session never hears the same sequence twice and nothing
 * loops audibly. It sums in beside the Layers, after the space stage (the phrases carry their
 * own room), with the generative bed of the Soundscape's Layers under it.
 *
 *   phrase buffer → equal-power envelope → release ─┐
 *   … at most two at once, overlapping …            ├→ level gain → output
 *
 * A release gain per phrase fades what is sounding when the stems stop or change set, so the
 * level gain only ever carries the level.
 *
 * The engine never fetches (architecture §2): the app decodes the files and hands the bank in
 * (`setBank`). Until it arrives, or for a set it lacks, the stems are silent and the bed plays
 * alone.
 */
import { afterAudioTime } from '../audio-clock.ts';
import { CONTROL_TICK_SECONDS, type ControlClock } from '../clock/control-clock.ts';
import { levelToGain, smoothGainTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import manifest from './stem-sets.json';

/** A Preset's stems: which set plays and how loud (0–1 through the level taper). */
export interface StemChoice {
  readonly set: string;
  readonly level: number;
}

/** Decoded phrases by set id. */
export type StemBank = ReadonlyMap<string, readonly AudioBuffer[]>;

/** A set as its manifest lists it (`stem-sets.json`, written by `tools/stems/`). */
export interface StemSet {
  /** The phrases' key, Hz: a Preset playing them sets its harmony's roots to this. */
  readonly rootHz: number;
  /** Each phrase's file, relative to the app's base URL, e.g. `stems/dusk/03.mp3`. */
  readonly phrases: readonly string[];
}

/** Every stem set the app ships, by id. */
export const STEM_SETS = manifest.sets as unknown as Readonly<Record<string, StemSet>>;

/** Each phrase fades in over this and out over this, overlapping the next by as much. */
export const STEM_CROSSFADE_SECONDS = 6;
/** A phrase is never chosen again while it is among the last this many (or all but one). */
export const STEM_NO_REPEAT = 3;
/** The first phrase starts this long after the stems can play. */
const START_DELAY_SECONDS = 0.1;
/** Phrases are scheduled at least this far ahead: two ticks, plus one for a late tick. */
const HORIZON_SECONDS = 2 * CONTROL_TICK_SECONDS + 1;
/** Points in each equal-power curve. */
const CURVE_POINTS = 64;

const RISE = Float32Array.from({ length: CURVE_POINTS }, (_, i) =>
  Math.sin((Math.PI / 2) * (i / (CURVE_POINTS - 1))),
);
const FALL = Float32Array.from(RISE).reverse();

export interface StemState {
  /** The set chosen now, or null. */
  readonly set: string | null;
  /** Indices of the phrases scheduled so far this session, in order. */
  readonly played: readonly number[];
}

export interface StemBus {
  readonly output: AudioNode;
  setBank(bank: StemBank): void;
  /** The playing Soundscape's stems (null: none), gliding the level over `seconds`. */
  setStems(choice: StemChoice | null, seconds: number): void;
  start(): void;
  stop(fadeSeconds: number): void;
  dispose(fadeSeconds: number): void;
  state(): StemState;
}

interface Voice {
  readonly source: AudioBufferSourceNode;
  readonly release: GainNode;
  readonly endsAt: number;
}

export function createStemBus(
  context: BaseAudioContext,
  random: RandomSource,
  clock: ControlClock,
): StemBus {
  const output = new GainNode(context, { gain: 0 });
  let bank: StemBank = new Map();
  let choice: StemChoice | null = null;
  let playing = false;
  let disposed = false;
  /** When the next phrase starts, or null before the first. */
  let nextAt: number | null = null;
  let played: number[] = [];
  let voices: Voice[] = [];

  const phrases = () => (choice ? (bank.get(choice.set) ?? []) : []);

  /** A phrase not among the last few played. */
  function choose(count: number): number {
    const window = Math.min(STEM_NO_REPEAT, count - 1);
    const recent = new Set(played.slice(Math.max(0, played.length - window)));
    const open = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.has(i));
    return open[Math.floor(random.next() * open.length)] ?? 0;
  }

  function schedule(at: number, buffer: AudioBuffer): number {
    const fade = Math.min(STEM_CROSSFADE_SECONDS, buffer.duration / 3);
    const envelope = new GainNode(context, { gain: 0 });
    const release = new GainNode(context);
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(envelope).connect(release).connect(output);
    envelope.gain.setValueCurveAtTime(RISE, at, fade);
    envelope.gain.setValueCurveAtTime(FALL, at + buffer.duration - fade, fade);
    source.start(at);
    source.stop(at + buffer.duration);
    const endsAt = at + buffer.duration;
    voices.push({ source, release, endsAt });
    source.onended = () => {
      source.disconnect();
      envelope.disconnect();
      release.disconnect();
      voices = voices.filter((each) => each.source !== source);
    };
    return endsAt - fade;
  }

  /** Keep phrases scheduled up to the horizon while there is something to play. */
  function fill(): void {
    if (!playing || disposed) return;
    const set = phrases();
    if (set.length === 0) return;
    const now = context.currentTime;
    nextAt ??= now + START_DELAY_SECONDS;
    while (nextAt < now + HORIZON_SECONDS) {
      const index = choose(set.length);
      const buffer = set[index];
      if (!buffer) return;
      played.push(index);
      nextAt = schedule(Math.max(nextAt, now), buffer);
    }
  }

  /** Fade every phrase sounding out over `seconds`, then stop it. */
  function releaseAll(seconds: number): void {
    const ending = voices;
    voices = [];
    nextAt = null;
    const at = context.currentTime + seconds;
    for (const { source, release, endsAt } of ending) {
      smoothGainTo(release.gain, 0, context, seconds);
      if (endsAt > at) source.stop(at);
    }
  }

  clock.every(fill);

  return {
    output,
    setBank(next) {
      if (disposed) return;
      bank = next;
      fill();
    },
    setStems(next, seconds) {
      if (disposed) return;
      const level = next ? Math.min(1, Math.max(0, next.level)) : 0;
      const changed = next?.set !== choice?.set;
      const sounding = voices.length > 0;
      if (changed && sounding) releaseAll(seconds);
      choice = next ? { set: next.set, level } : null;
      if (changed) played = [];
      if (playing) smoothGainTo(output.gain, levelToGain(level), context, seconds);
      // A new set starts as the old one finishes fading.
      if (changed && choice) {
        nextAt = context.currentTime + (sounding ? seconds : START_DELAY_SECONDS);
      }
      fill();
    },
    start() {
      if (disposed || playing) return;
      playing = true;
      smoothGainTo(output.gain, levelToGain(choice?.level ?? 0), context, 0);
      fill();
    },
    stop(fadeSeconds) {
      if (disposed || !playing) return;
      playing = false;
      releaseAll(fadeSeconds);
    },
    dispose(fadeSeconds) {
      if (disposed) return;
      if (playing) {
        playing = false;
        releaseAll(fadeSeconds);
      }
      disposed = true;
      afterAudioTime(context, fadeSeconds, () => output.disconnect());
    },
    state() {
      return { set: choice?.set ?? null, played: [...played] };
    },
  };
}
