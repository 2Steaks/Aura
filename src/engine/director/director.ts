/**
 * Generative director (audio-engine ticket 06): the slow musical decisions. It chooses a
 * progression of chords from the Soundscape's harmonic vocabulary and how dense each chord
 * is, and announces each change ahead of time so the pads can cross-fade into it on the
 * audio clock. (Filter evolution is the modulation bank's brightness walk; texture event
 * timing joins in ticket 07.)
 *
 * Every decision is controlled randomness within the Soundscape's ranges:
 * - **When**: jittered intervals within `harmony.chordChangeSeconds` (no two equal gaps in a
 *   row, so changes never fall into a pulse).
 * - **What**: a weighted choice over every chord the vocabulary allows (each root in
 *   `harmony.pitchSet` × each of `harmony.chordShapes`), never one of the last two chords.
 *   Weights favour shared pitches (smooth voice-leading), root moves by a fourth or fifth,
 *   and a gentle pull back to the home root, so the harmony wanders but stays rooted.
 * - **How dense**: a bounded walk within `variation.density` sets how many of the shape's
 *   tones sound (the quietest drop out first, never below three).
 *
 * Decisions lie on their own seeded timeline from the engine's creation and are made up to
 * `HORIZON_SECONDS` ahead on control-clock ticks (ADR 0007), so they never depend on when a
 * tick runs.
 */
import type { ControlClock } from '../clock/control-clock.ts';
import type { HarmonicCentre } from '../harmony/harmonic-centre.ts';
import { boundedRandomWalk, jitteredIntervals, type RandomWalk } from '../random/controlled.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { COMMON_TONE_CENTS, voiceChord, type VoicedTone } from './voicing.ts';

export interface Chord {
  /** Sequence number, from 0: each decided chord has its own. */
  readonly index: number;
  /** Context time the change into this chord begins (its cross-fade starts here). */
  readonly at: number;
  /** The chord's root, Hz: the harmonic centre's root × `ratio`. */
  readonly rootHz: number;
  /** Ratio from the Soundscape's pitch set. */
  readonly ratio: number;
  /** Index into the Soundscape's chord shapes. */
  readonly shape: number;
  /** The voiced tones, low to high. */
  readonly tones: readonly VoicedTone[];
}

export interface Director {
  /** The chord in effect at `time` (its change has begun). */
  chordAt(time: number): Chord;
  /** Chords already decided whose change begins after `time`, in order. */
  upcoming(time: number): readonly Chord[];
  /** Be told of each newly decided chord, ahead of its time. Returns an unsubscribe. */
  subscribe(listener: (chord: Chord) => void): () => void;
  /** How long each chord change cross-fades, seconds (shorter than the shortest gap). */
  readonly crossfadeSeconds: number;
  /**
   * Follow a newly loaded Soundscape. `fresh` (nothing is playing) restarts the timeline as if
   * the engine had been created with it; otherwise later decisions use it, and chords already
   * announced stand.
   */
  load(soundscape: Soundscape, fresh: boolean): void;
}

/** How far ahead chords are decided and announced. */
export const HORIZON_SECONDS = 12;
/** The cross-fade takes at most this long, and at most this share of the shortest gap. */
const MAX_CROSSFADE_SECONDS = 16;
const CROSSFADE_SHARE_OF_GAP = 0.75;
/** Chords remembered and not chosen again. */
const MEMORY = 2;
const MIN_TONES = 3;
/** A thinned chord's levels rise by at most this factor (+4 dB) to keep the shape's energy. */
const MAX_DENSITY_COMPENSATION = 10 ** (4 / 20);

/** Root-motion preference by interval class (cents, folded to the nearer direction). */
function motionWeight(fromRatio: number, toRatio: number): number {
  const interval = (((1200 * Math.log2(toRatio / fromRatio)) % 1200) + 1200) % 1200;
  const folded = Math.min(interval, 1200 - interval);
  if (folded < COMMON_TONE_CENTS) return 0.7; // same root, new shape: a change of colour
  if (Math.abs(folded - 500) < 30) return 1; // a fourth or a fifth
  if (folded < 250) return 0.8; // a step
  return 0.6;
}
/** Extra weight for coming home to the pitch set's first root. */
const HOME_WEIGHT = 1.4;

/** Pitch classes (cents within the octave) of a chord shape on a root ratio. */
function pitchClasses(ratio: number, shape: Soundscape['harmony']['chordShapes'][number]) {
  return shape.tones.map(
    ({ ratio: tone }) => (((1200 * Math.log2(ratio * tone)) % 1200) + 1200) % 1200,
  );
}

function sharedPitchClasses(a: readonly number[], b: readonly number[]): number {
  return a.filter((x) =>
    b.some(
      (y) => Math.abs(x - y) < COMMON_TONE_CENTS || Math.abs(x - y) > 1200 - COMMON_TONE_CENTS,
    ),
  ).length;
}

export function createDirector(
  context: BaseAudioContext,
  random: RandomSource,
  clock: ControlClock,
  harmony: HarmonicCentre,
  initial: Soundscape,
): Director {
  const listeners = new Set<(chord: Chord) => void>();
  let soundscape = initial;
  /** Timelines started so far: each live reload decides on a fresh sub-stream. */
  let timelines = 0;
  let stream: RandomSource;
  let intervals: { next(): number };
  let density: RandomWalk | null = null;
  let chords: Chord[];
  let nextAt: number;
  let crossfadeSeconds = 0;

  /** Adopt `next`'s timing and density range; the density walk continues from where it is. */
  function settings(next: Soundscape): void {
    soundscape = next;
    const gaps = next.harmony.chordChangeSeconds;
    crossfadeSeconds = Math.min(MAX_CROSSFADE_SECONDS, gaps.min * CROSSFADE_SHARE_OF_GAP);
    intervals = jitteredIntervals(stream, gaps);
    const range = next.variation.density;
    density = boundedRandomWalk(
      stream,
      range,
      (range.maxChangePerMinute * (gaps.min + gaps.max)) / 2 / 60,
      density?.value,
    );
  }

  const densityNow = () => density?.value ?? 0.5;

  /** The chord for `ratio` and `shape`, voiced from `previous` at the current density. */
  function voiced(ratio: number, shapeIndex: number, previous: readonly VoicedTone[]) {
    const shape = soundscape.harmony.chordShapes[shapeIndex] ?? soundscape.harmony.chordShapes[0];
    const tones = shape?.tones ?? [];
    const keep = Math.max(
      Math.min(MIN_TONES, tones.length),
      Math.round(MIN_TONES + (tones.length - MIN_TONES) * densityNow()),
    );
    const loudest = [...tones].sort((a, b) => b.weight - a.weight).slice(0, keep);
    const voicing = voiceChord(
      harmony.rootHz * ratio,
      loudest,
      soundscape.harmony.voicingHz,
      previous,
    );
    // A thinned chord keeps the full shape's energy, so density changes texture, not loudness.
    const energy = (list: readonly { weight: number }[]) =>
      list.reduce((sum, { weight }) => sum + weight * weight, 0);
    const scale = Math.min(
      MAX_DENSITY_COMPENSATION,
      Math.sqrt(energy(tones) / Math.max(1e-9, energy(voicing))),
    );
    return voicing.map((tone) => ({ ...tone, weight: tone.weight * scale }));
  }

  function decide(at: number, previous: Chord | undefined): Chord {
    const { pitchSet, chordShapes } = soundscape.harmony;
    const home = pitchSet[0] ?? 1;
    if (!previous) {
      // Begin at home, in a shape chosen by weight.
      const shape = pick(chordShapes.map(({ weight }) => weight));
      return {
        index: 0,
        at,
        rootHz: harmony.rootHz * home,
        ratio: home,
        shape,
        tones: voiced(home, shape, []),
      };
    }
    const recent = chords.slice(-MEMORY);
    const current = chordShapes[previous.shape];
    const currentClasses = current ? pitchClasses(previous.ratio, current) : [];
    const candidates: { ratio: number; shape: number; weight: number }[] = [];
    for (const ratio of pitchSet) {
      for (const [shape, spec] of chordShapes.entries()) {
        if (recent.some((chord) => chord.ratio === ratio && chord.shape === shape)) continue;
        const shared = sharedPitchClasses(currentClasses, pitchClasses(ratio, spec));
        const weight =
          spec.weight *
          motionWeight(previous.ratio, ratio) *
          (1 + shared) *
          (ratio === home ? HOME_WEIGHT : 1);
        if (weight > 0) candidates.push({ ratio, shape, weight });
      }
    }
    // A vocabulary too small to avoid the memory: allow anything but the current chord.
    const pool =
      candidates.length > 0
        ? candidates
        : pitchSet.flatMap((ratio) =>
            chordShapes
              .map((spec, shape) => ({ ratio, shape, weight: spec.weight || 1 }))
              .filter((c) => !(c.ratio === previous.ratio && c.shape === previous.shape)),
          );
    const chosen = pool[pick(pool.map(({ weight }) => weight))] ?? { ratio: home, shape: 0 };
    density?.step();
    return {
      index: previous.index + 1,
      at,
      rootHz: harmony.rootHz * chosen.ratio,
      ratio: chosen.ratio,
      shape: chosen.shape,
      tones: voiced(chosen.ratio, chosen.shape, previous.tones),
    };
  }

  function pick(weights: readonly number[]): number {
    const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
    let target = stream.next() * total;
    for (const [index, weight] of weights.entries()) {
      target -= Math.max(0, weight);
      if (target < 0) return index;
    }
    return Math.max(0, weights.length - 1);
  }

  function begin(at: number): void {
    stream = random.fork(`timeline-${timelines++}`);
    density = null;
    settings(soundscape);
    chords = [decide(at, undefined)];
    nextAt = at + intervals.next();
  }

  function extend(): void {
    while (nextAt <= context.currentTime + HORIZON_SECONDS) {
      const chord = decide(nextAt, chords[chords.length - 1]);
      chords.push(chord);
      // Keep the history short: the current chord and the memory are all that matter.
      if (chords.length > MEMORY + 8) chords.splice(0, chords.length - (MEMORY + 8));
      nextAt += intervals.next();
      for (const listener of listeners) listener(chord);
    }
  }

  begin(context.currentTime);
  clock.every(extend);

  return {
    get crossfadeSeconds() {
      return crossfadeSeconds;
    },
    chordAt(time) {
      let current = chords[0];
      for (const chord of chords) if (chord.at <= time) current = chord;
      // There is always at least the first chord.
      return current as Chord;
    },
    upcoming(time) {
      return chords.filter((chord) => chord.at > time);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load(next, fresh) {
      soundscape = next;
      if (fresh) {
        timelines = 0;
        begin(context.currentTime);
        extend();
      } else {
        settings(next);
      }
    },
  };
}
