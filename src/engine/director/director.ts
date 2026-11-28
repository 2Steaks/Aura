/**
 * Generative director (audio-engine ticket 06): the slow musical decisions. It chooses a
 * progression of chords from the Soundscape's harmonic vocabulary and how dense each chord
 * is, and announces each change ahead of time so the pads can cross-fade into it on the
 * audio clock. It also cues the sparse texture events (ticket 07): when each happens, which
 * kind, and which tone of the chord sounding then it takes. (Filter evolution is the
 * modulation bank's brightness walk.)
 *
 * Every decision is controlled randomness within the Soundscape's ranges:
 * - **When**: jittered intervals within `harmony.chordChangeSeconds` (no two equal gaps in a
 *   row, so changes never fall into a pulse).
 * - **What**: a weighted choice over every chord the vocabulary allows (each root in
 *   `harmony.pitchSet` × each of `harmony.chordShapes`), never one of the last two chords.
 *   Weights favour shared pitches (smooth voice-leading), root moves by a fourth or fifth,
 *   and a gentle pull back to the home root, so the harmony wanders but stays rooted. Only
 *   candidates whose voicing moves at most `MAX_MOVING_VOICES` voices are considered, when
 *   any exist (sound design language: a change moves one or two voices, the rest are held).
 * - **How dense**: a bounded walk within `variation.density` sets how many of the shape's
 *   tones sound (the quietest drop out first, never below three).
 * - **Texture cues**: jittered gaps from `texture.eventsPerMinute` (never closer to a fixed
 *   period than `MIN_CUE_GAP_SPREAD` allows), a kind by `texture.events` weight (never the
 *   same kind twice running while another is enabled), and a tone of the chord in effect at
 *   the cue, weighted by its level and never the previous cue's tone. Cues have their own
 *   sub-stream, so they never shift a chord decision.
 *
 * Decisions lie on their own seeded timeline from the engine's creation and are made up to
 * `HORIZON_SECONDS` ahead on control-clock ticks (ADR 0007), so they never depend on when a
 * tick runs.
 */
import type { ControlClock } from '../clock/control-clock.ts';
import type { HarmonicCentre } from '../harmony/harmonic-centre.ts';
import { NEUTRAL_DENSITY, type DensityMacro } from '../macros/macros.ts';
import type { Range } from '../range.ts';
import {
  boundedRandomWalk,
  jitteredIntervals,
  weightedChoiceWithoutRepeat,
  type RandomWalk,
  type WeightedChooser,
} from '../random/controlled.ts';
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
  /**
   * How long the change into this chord cross-fades, when it differs from the director's
   * `crossfadeSeconds`: a Soundscape transition's chord (ticket 09) takes the transition's.
   */
  readonly crossfadeSeconds?: number;
}

export type TextureEventKind = 'glint' | 'grain' | 'resonance';
export const TEXTURE_EVENT_KINDS: readonly TextureEventKind[] = ['glint', 'grain', 'resonance'];

/** A texture event, decided ahead: the texture Layer shapes and plays it. */
export interface TextureCue {
  /** Sequence number, from 0 on each timeline. */
  readonly index: number;
  /** Context time the event begins (its attack starts here). */
  readonly at: number;
  readonly kind: TextureEventKind;
  /** A tone of the chord in effect at `at`, Hz; the Layer moves it into the kind's register. */
  readonly toneHz: number;
}

export interface Director {
  /** The chord in effect at `time` (its change has begun). */
  chordAt(time: number): Chord;
  /** Chords already decided whose change begins after `time`, in order. */
  upcoming(time: number): readonly Chord[];
  /** Be told of each newly decided chord, ahead of its time. Returns an unsubscribe. */
  subscribe(listener: (chord: Chord) => void): () => void;
  /** Texture cues already decided that begin after `time`, in order. */
  upcomingCues(time: number): readonly TextureCue[];
  /** Be told of each newly decided texture cue, ahead of its time. Returns an unsubscribe. */
  subscribeCues(listener: (cue: TextureCue) => void): () => void;
  /** How long each chord change cross-fades, seconds (shorter than the shortest gap). */
  readonly crossfadeSeconds: number;
  /**
   * Follow a newly loaded Soundscape. `fresh` (nothing is playing) restarts the timeline as if
   * the engine had been created with it; otherwise later decisions use it, and chords already
   * announced stand.
   */
  load(soundscape: Soundscape, fresh: boolean): void;
  /**
   * The density macro (ticket 08): an offset on chord density and a factor on the texture
   * event rate, heard from the next decisions on (never the ones already announced).
   */
  setDensity(macro: DensityMacro): void;
  /**
   * Move into a newly loaded Soundscape while playing (ticket 09): adopt it as `load` does,
   * and voice-lead into its vocabulary with a transition chord cross-fading over `seconds`.
   * The chord comes as soon as no change is under way: now, or when the change in progress
   * (or one already announced) has finished, since announced chords stand. A transition
   * while one is still waiting to begin doesn't add another: the change after it uses the
   * newest Soundscape and the transition's cross-fade. Returns when the transition chord
   * begins.
   */
  transition(soundscape: Soundscape, seconds: number): number;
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
/** The sparsest cueing, whatever the Soundscape's minimum rate: one event per two minutes. */
const MIN_CUES_PER_MINUTE = 0.5;
/**
 * Cue gaps span at least this share of their mean (±25%): a Soundscape giving one exact rate
 * still gets irregular events, never a metronome.
 */
const MIN_CUE_GAP_SPREAD = 0.5;
/**
 * Cues are decided and announced this far ahead: more than two control ticks, so a late tick
 * never makes one late, and short, because the texture Layer builds each event's nodes when
 * it is announced (at the busiest rate, at most 3 wait beside the 4 sounding).
 */
export const CUE_HORIZON_SECONDS = 5;
/**
 * The busiest cueing the density macro may reach: the Soundscape bound on events per minute
 * (`SOUNDSCAPE_BOUNDS`, kept equal by a test; not imported, which would make a module cycle).
 * The texture Layer's held-node bound is sized for it.
 */
export const BUSIEST_CUES_PER_MINUTE = 30;
/** Cues kept for `upcomingCues`: far more than fit in the horizon at the fastest rate. */
const MAX_KEPT_CUES = 16;

/** Gaps between cues, seconds, for a rate range in events per minute; null for no events. */
export function cueGaps({ min, max }: Range): Range | null {
  if (!(max > 0)) return null;
  const slowest = Math.min(max, Math.max(min, MIN_CUES_PER_MINUTE));
  const gaps = { min: 60 / max, max: 60 / slowest };
  const mean = (gaps.min + gaps.max) / 2;
  const half = Math.max(gaps.max - gaps.min, mean * MIN_CUE_GAP_SPREAD) / 2;
  return { min: mean - half, max: mean + half };
}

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
/**
 * A chord change sounds at most this many new tones; every other tone is held. A preference
 * for shared pitches alone still let changes through that moved every voice.
 */
export const MAX_MOVING_VOICES = 2;

/** Tones of `next` not already sounding in `previous` (within `COMMON_TONE_CENTS`). */
export function movedVoices(previous: readonly VoicedTone[], next: readonly VoicedTone[]): number {
  return next.filter(
    ({ frequencyHz }) =>
      !previous.some(
        (held) => Math.abs(1200 * Math.log2(frequencyHz / held.frequencyHz)) < COMMON_TONE_CENTS,
      ),
  ).length;
}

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
  const cueListeners = new Set<(cue: TextureCue) => void>();
  let soundscape = initial;
  /** Timelines started so far: each live reload decides on a fresh sub-stream. */
  let timelines = 0;
  let stream: RandomSource;
  let intervals: { next(): number };
  let density: RandomWalk | null = null;
  let chords: Chord[];
  let nextAt: number;
  let crossfadeSeconds = 0;
  /** The texture cue timeline: its own sub-stream, gaps and kind chooser. */
  let cueStream: RandomSource;
  let cueIntervals: { next(): number } | null = null;
  /** The Soundscape's own cue gaps, which `cueIntervals` draws within. */
  let baseCueGap: Range | null = null;
  let densityMacro = NEUTRAL_DENSITY;
  /** A transition's cross-fade, for the next decided chord when one was waiting (above). */
  let pendingTransitionSeconds: number | null = null;
  let cueKinds: WeightedChooser | null = null;
  let cues: TextureCue[] = [];
  let nextCueAt = Infinity;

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
    const weights = TEXTURE_EVENT_KINDS.map((kind) => next.texture.events[kind]);
    const cueGap = cueGaps(next.texture.eventsPerMinute);
    const enabled = cueGap !== null && weights.some((weight) => weight > 0);
    cueIntervals = enabled ? jitteredIntervals(cueStream, cueGap) : null;
    baseCueGap = enabled ? cueGap : null;
    cueKinds = enabled ? weightedChoiceWithoutRepeat(cueStream, weights) : null;
  }

  const densityNow = () =>
    Math.min(1, Math.max(0, (density?.value ?? 0.5) + densityMacro.densityOffset));

  /**
   * The next cue gap: drawn within the Soundscape's gaps, then placed at the same position
   * within the gaps of its rate scaled by the density macro (never above the engine's busiest
   * rate). Scaling the range rather than each gap keeps the spread, so a busier texture is
   * still irregular, and keeps the cap that bounds how many events wait to sound.
   */
  function nextCueGap(intervals: { next(): number }): number {
    const gap = intervals.next();
    if (!baseCueGap || densityMacro.eventRate === 1) return gap;
    const busiest = BUSIEST_CUES_PER_MINUTE;
    const { min, max } = soundscape.texture.eventsPerMinute;
    const scaled = cueGaps({
      min: Math.min(busiest, min * densityMacro.eventRate),
      max: Math.min(busiest, max * densityMacro.eventRate),
    });
    if (!scaled) return gap;
    const position = (gap - baseCueGap.min) / Math.max(1e-9, baseCueGap.max - baseCueGap.min);
    return scaled.min + position * (scaled.max - scaled.min);
  }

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
    density?.step();
    // Voice every candidate from the chord sounding now and keep those that hold all but
    // MAX_MOVING_VOICES of their tones. When the vocabulary allows none (a single open shape
    // on an unrelated root, say), keep the ones that move the fewest: the memory rule above is
    // never broken for voice-leading, because returning to a recent chord sounds like a loop.
    const voicings = pool.map((candidate) => {
      const tones = voiced(candidate.ratio, candidate.shape, previous.tones);
      return { ...candidate, tones, moved: movedVoices(previous.tones, tones) };
    });
    const limit = Math.max(MAX_MOVING_VOICES, Math.min(...voicings.map(({ moved }) => moved)));
    const smooth = voicings.filter(({ moved }) => moved <= limit);
    const chosen = smooth[pick(smooth.map(({ weight }) => weight))] ?? smooth[0];
    // Nothing but the current chord is possible (one root, one shape): hold it.
    if (!chosen) return { ...previous, index: previous.index + 1, at };
    return {
      index: previous.index + 1,
      at,
      rootHz: harmony.rootHz * chosen.ratio,
      ratio: chosen.ratio,
      shape: chosen.shape,
      tones: chosen.tones,
    };
  }

  function pick(weights: readonly number[], from: RandomSource = stream): number {
    const total = weights.reduce((sum, weight) => sum + Math.max(0, weight), 0);
    let target = from.next() * total;
    for (const [index, weight] of weights.entries()) {
      target -= Math.max(0, weight);
      if (target < 0) return index;
    }
    return Math.max(0, weights.length - 1);
  }

  /** The cue at `at`: a kind, and a tone of the chord then (not the previous cue's tone). */
  function cue(at: number, kinds: WeightedChooser): TextureCue {
    const kind = TEXTURE_EVENT_KINDS[kinds.next()] ?? 'glint';
    const previous = cues[cues.length - 1];
    const tones = chordAt(at).tones;
    const choices = tones.filter(
      ({ frequencyHz }) => tones.length < 2 || frequencyHz !== previous?.toneHz,
    );
    const tone =
      choices[
        pick(
          choices.map(({ weight }) => weight),
          cueStream,
        )
      ];
    return {
      index: (previous?.index ?? -1) + 1,
      at,
      kind,
      toneHz: tone?.frequencyHz ?? harmony.rootHz,
    };
  }

  function begin(at: number): void {
    const timeline = timelines++;
    stream = random.fork(`timeline-${timeline}`);
    cueStream = random.fork(`cues-${timeline}`);
    density = null;
    settings(soundscape);
    chords = [decide(at, undefined)];
    nextAt = at + intervals.next();
    cues = [];
    nextCueAt = cueIntervals ? at + nextCueGap(cueIntervals) : Infinity;
  }

  function chordAt(time: number): Chord {
    let current = chords[0];
    for (const chord of chords) if (chord.at <= time) current = chord;
    // There is always at least the first chord.
    return current as Chord;
  }

  function extend(): void {
    while (nextAt <= context.currentTime + HORIZON_SECONDS) {
      const decided = decide(nextAt, chords[chords.length - 1]);
      const chord =
        pendingTransitionSeconds === null
          ? decided
          : { ...decided, crossfadeSeconds: pendingTransitionSeconds };
      pendingTransitionSeconds = null;
      chords.push(chord);
      // Keep the history short: the current chord and the memory are all that matter.
      if (chords.length > MEMORY + 8) chords.splice(0, chords.length - (MEMORY + 8));
      nextAt += intervals.next();
      for (const listener of listeners) listener(chord);
    }
    // Cues after chords: every chord up to the horizon is decided, so `chordAt` is final.
    while (nextCueAt <= context.currentTime + CUE_HORIZON_SECONDS && cueIntervals && cueKinds) {
      const next = cue(nextCueAt, cueKinds);
      cues.push(next);
      if (cues.length > MAX_KEPT_CUES) cues.splice(0, cues.length - MAX_KEPT_CUES);
      nextCueAt += nextCueGap(cueIntervals);
      for (const listener of cueListeners) listener(next);
    }
  }

  begin(context.currentTime);
  clock.every(extend);

  return {
    get crossfadeSeconds() {
      return crossfadeSeconds;
    },
    chordAt,
    upcoming(time) {
      return chords.filter((chord) => chord.at > time);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    upcomingCues(time) {
      return cues.filter((each) => each.at > time);
    },
    subscribeCues(listener) {
      cueListeners.add(listener);
      return () => cueListeners.delete(listener);
    },
    load(next, fresh) {
      soundscape = next;
      if (fresh) {
        timelines = 0;
        begin(context.currentTime);
        extend();
      } else {
        const wasCueing = cueIntervals !== null;
        settings(next);
        // Cues newly enabled start from now; already-decided cues stand.
        if (!cueIntervals) nextCueAt = Infinity;
        else if (!wasCueing) nextCueAt = context.currentTime + nextCueGap(cueIntervals);
      }
    },
    setDensity(macro) {
      densityMacro = macro;
    },
    transition(next, seconds) {
      const now = context.currentTime;
      const last = chords[chords.length - 1];
      // When the latest change has finished (the first chord has none: it came with a fade-in).
      const lastEnds =
        last && last.index > 0 ? last.at + (last.crossfadeSeconds ?? crossfadeSeconds) : now;
      soundscape = next;
      const wasCueing = cueIntervals !== null;
      settings(next);
      if (!cueIntervals) nextCueAt = Infinity;
      else if (!wasCueing) nextCueAt = now + nextCueGap(cueIntervals);
      if (last && last.at > now) {
        // Announced and waiting: it stands; the change after it is the transition.
        nextAt = lastEnds;
        pendingTransitionSeconds = seconds;
        return nextAt;
      }
      const at = Math.max(now, lastEnds);
      const chord = { ...decide(at, last), crossfadeSeconds: seconds };
      chords.push(chord);
      if (chords.length > MEMORY + 8) chords.splice(0, chords.length - (MEMORY + 8));
      nextAt = at + seconds + intervals.next();
      pendingTransitionSeconds = null;
      for (const listener of listeners) listener(chord);
      return at;
    },
  };
}
