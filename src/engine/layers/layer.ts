/**
 * The layer contract (architecture §6). Every Layer implements it; the facade knows only
 * this contract and the registry, never a concrete Layer.
 */
import type { ControlClock } from '../clock/control-clock.ts';
import type { NoiseBedBank } from '../beds/player.ts';
import type { ParameterDefinition } from '../params/parameter.ts';
import type { Director } from '../director/director.ts';
import type { HarmonicCentre } from '../harmony/harmonic-centre.ts';
import type { ModulationBank } from '../modulation/modulation-bank.ts';
import type { BeatSampleBank } from '../pulse/beat-bank.ts';
import type { QualityLimits } from '../quality.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';

/**
 * The lowest share of its designed beat rate a tonal Layer's movement Parameter can reach
 * (audio-engine ticket 13). Below it, the pairs' beats slow into deep, minute-long swells,
 * and at 0 they phase-lock and sum louder; the routes still scale all the way to 0. The floor
 * is Sleep's designed pad rate, the calmest shimmer any Mode uses, so no shipped sound changes.
 */
export const BEAT_RATE_FLOOR = 0.15;

/** The movement Parameter as the pairs' beat rate sees it: never below the floor. */
export const beatRateMovement = (movement: number): number => Math.max(movement, BEAT_RATE_FLOOR);

/** What the engine hands a Layer when it creates it. */
export interface LayerContext {
  readonly context: BaseAudioContext;
  /** This Layer's own labelled sub-stream of the engine's Random source. */
  readonly random: RandomSource;
  /**
   * The Soundscape currently loaded, already validated. A Layer reads it when it starts a
   * Bloom, so a newly loaded Soundscape is heard from the next Bloom on.
   */
  soundscape(): Soundscape;
  /** The engine's shared tonal root: every Layer plays in this key. Read at each Bloom. */
  readonly harmony: HarmonicCentre;
  /** The generative director: the chord progression the pads follow. */
  readonly director: Director;
  /**
   * The engine's control clock (ADR 0007), for a Layer that schedules on its own grid (the
   * pulse). Most Layers follow the director or the modulation bank instead.
   */
  readonly clock: ControlClock;
  /** Shared slow-movement sources a Layer routes to its AudioParams (routing table). */
  readonly modulation: ModulationBank;
  /**
   * True if the engine's AudioWorklet modules are loaded on this context and allowed; a Layer
   * that uses one falls back to native sources when false (ADR 0008).
   */
  readonly worklets: boolean;
  /**
   * What the current quality tier allows (ticket 10). Read when deciding, never cached: a
   * tier change is heard from the Layer's next decision (a chord, a cue).
   */
  quality(): QualityLimits;
  /**
   * The Pulse's recorded hits once the app has decoded them (ADR 0022), or null until then (the
   * Pulse synthesises its hits meanwhile). Read at each hit.
   */
  beatSamples(): BeatSampleBank | null;
  /**
   * The rendered noise bed for the current Preset once the app has fetched its first chunk
   * (ADR 0031), or null. Only the reduced tier plays it; the live engine runs otherwise.
   */
  noiseBed(): NoiseBedBank | null;
}

/** A running Layer instance. `P` is the union of its local parameter names. */
export interface Layer<P extends string = string> {
  /**
   * The Layer's output. The engine connects it through an engine-owned level gain to the
   * master bus, so level is smoothed identically whatever the Layer is built from.
   */
  readonly output: AudioNode;
  /** Begin sounding, fading in on the audio clock. No-op if already sounding. */
  start(): void;
  /**
   * Fade to exactly 0 over `fadeSeconds`, from whatever level it has reached (even
   * mid fade-in), then release sources. Never cuts off at a non-zero level. A `start`
   * during the fade-out must not cut the fading sound off either.
   */
  stop(fadeSeconds: number): void;
  /**
   * Apply a value the engine has already clamped to the parameter's safe range. The Layer
   * must reach the graph through `smoothTo` with the definition's smoothing time, or with
   * `smoothingSeconds` when given (a macro's slower glide).
   */
  setParameter(name: P, value: number, smoothingSeconds?: number): void;
  /**
   * The Layer's level target (0–1, already clamped), whenever it changes, and once at creation.
   * For a Layer that can rest while muted (the pulse stops scheduling hits at 0); the engine
   * still owns the level gain itself.
   */
  levelChanged?(level: number): void;
  /**
   * How much the Layer is sounding right now, 0–1, from its own fade schedule (not from
   * analysing audio): 0 when silent, 1 when fully faded in. Cheap: read for the snapshot.
   */
  activity(): number;
  /**
   * Release every node once any fade already scheduled by `stop` has finished; later
   * calls are no-ops. The engine calls `stop` (with a short fade) first.
   */
  dispose(): void;
  /**
   * Cross-fade into the Soundscape just loaded, over `seconds`, while playing (ticket 09).
   * Layers built from Blooms cross-fade into a new Bloom; a Layer without this follows the
   * new Soundscape another way (the pads: the director's transition chord) or from its next
   * start.
   */
  transition?(seconds: number): void;
  /**
   * A tier change (ticket 10): a Layer whose source depends on it (the noise bed, ADR 0031)
   * cross-fades to the new source now; the rest ignore it.
   */
  qualityChanged?(seconds: number): void;
  /**
   * True while the Layer's sound already carries its own room (the rendered noise bed), so the
   * engine must not add its reverb/delay sends on top (ADR 0031). Absent: always use them.
   */
  dry?(): boolean;
  /**
   * For Layers made of short-lived events (the texture): how many are sounding and the nodes
   * they hold right now, so a snapshot can show they are released as they end.
   */
  events?(): EventStats;
}

/** A Layer's live events and the nodes they hold beyond its fixed graph. */
export interface EventStats {
  /** Events sounding now. */
  readonly active: number;
  /** Events built and waiting for their start time (cued ahead on the audio clock). */
  readonly scheduled: number;
  /** AudioNodes the sounding and scheduled events hold, not yet released. */
  readonly nodes: number;
}

/** A Layer type: its typed parameter set plus a factory. */
export interface LayerDefinition<P extends string = string> {
  readonly parameters: Readonly<Record<P, ParameterDefinition>>;
  /** Level when a Soundscape doesn't set one (the engine default, 1, when absent). */
  readonly defaultLevel?: number;
  /** Send defaults when a Soundscape doesn't set them (the engine-wide ones when absent). */
  readonly defaultSends?: Readonly<Partial<Record<'reverb-send' | 'delay-send', number>>>;
  create(layerContext: LayerContext): Layer<P>;
}
