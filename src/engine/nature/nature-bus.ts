/**
 * The Nature bus (ADR 0021): the listener's blend of outdoor sounds, beside the Layers. Each
 * available source is a Bloom lifecycle behind a weight gain, the weights come from the grid
 * (`grid.ts`), and the summed sources pass through one level gain.
 *
 *   source Bloom → weight gain (the grid's equal-power weight, gliding as the marker moves)
 *   → Mode trim (how the Mode tempers this source) ─┐
 *   … one per available source, summed in a fixed order …  ├→ level gain → high-pass → output
 *
 * The high-pass (`INFRASONIC_CUT_HZ`) takes out what no speaker plays and every Mode keeps out of
 * its Layers: wind gusts and the fire's roar carry energy below 25 Hz.
 *
 * A source is built only while it is heard: the engine is playing, nature is on, and the
 * marker gives it weight. Moving the marker off a source keeps it alive for a few seconds, so
 * dragging back and forth across a boundary doesn't rebuild it each time, then releases it
 * (its weight gain is already at 0, so the release is silent). A source that newly gains
 * weight while playing fades in as any Bloom does.
 */
import { CONTROL_TICK_SECONDS, type ControlClock } from '../clock/control-clock.ts';
import { afterAudioTime } from '../audio-clock.ts';
import { FADE_OUT_SECONDS } from '../fade-envelope.ts';
import { createBloomLifecycle, type BloomLifecycle } from '../layers/bloom.ts';
import { connectSummed } from '../mix.ts';
import { MAX_SHELVING_Q_DB } from '../params/filter-limits.ts';
import { levelToGain, smoothGainTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import {
  AVAILABLE_NATURE_SOURCES,
  clampNatureBlend,
  NATURE_SOURCES,
  natureWeights,
  sceneWeights,
  SILENT_WEIGHTS,
  type NatureBlend,
  type NatureScene,
  type NatureSourceId,
  type NatureWeights,
} from './grid.ts';
import { buildBirds } from './birds.ts';
import { buildBonfire } from './bonfire.ts';
import { buildLeaves } from './leaves.ts';
import { buildBrook } from './brook.ts';
import { buildCrickets } from './crickets.ts';
import { buildRain } from './rain.ts';
import type { NatureControls, NatureSourceBuilder } from './source.ts';
import { buildThunder } from './thunder.ts';
import { buildWaves } from './waves.ts';
import { buildWind } from './wind.ts';

const BUILDERS: Partial<Record<NatureSourceId, NatureSourceBuilder>> = {
  birds: buildBirds,
  brook: buildBrook,
  leaves: buildLeaves,
  rain: buildRain,
  wind: buildWind,
  thunder: buildThunder,
  bonfire: buildBonfire,
  crickets: buildCrickets,
  waves: buildWaves,
};

/** Weights glide over this long: the blend follows a drag closely but never steps. */
const WEIGHT_SMOOTHING_SECONDS = 0.25;
/** The level glides like a Layer level. */
const LEVEL_SMOOTHING_SECONDS = 0.3;
/** A source left without weight is released after this long. */
const RELEASE_HOLD_SECONDS = 8;
/**
 * Automation is scheduled this far ahead of now: two control ticks and a margin, so a late
 * tick never leaves a gap.
 */
/** Below this, nothing a speaker plays: Butterworth, so the audible low end is untouched. */
export const INFRASONIC_CUT_HZ = 30;
const LOOKAHEAD_SECONDS = 2 * CONTROL_TICK_SECONDS + 1;

export interface NatureState {
  /** The listener's blend as clamped, or null when it is off. */
  readonly blend: NatureBlend | null;
  /** The playing Soundscape's designed scene, heard in place of the blend; null for none. */
  readonly scene: NatureScene | null;
  /** Each source's weight from the marker (all 0 when off), as the target, not mid-glide. */
  readonly weights: NatureWeights;
  /** Sources with a live Bloom (sounding, fading, or held without weight). */
  readonly sounding: readonly NatureSourceId[];
}

export interface NatureBus {
  readonly output: AudioNode;
  /**
   * How the Mode tempers each source, dB (≤ 0, clamped to −24), gliding over `seconds` (0: at
   * once). Sources not named are as designed.
   */
  setTrims(trims: NatureTrims, seconds: number): void;
  /**
   * The listener's blend, or null for off. Values are clamped; non-finite blends are ignored.
   * `atOnce` (nothing is sounding): no glide, so the next start begins at the new blend.
   */
  set(blend: NatureBlend | null, atOnce: boolean): void;
  /**
   * The playing Soundscape's designed scene (ADR 0024), or null to hear the listener's blend
   * again, gliding over `seconds` (a Soundscape's transition; 0: at once). Its level is clamped
   * to 0–1; the blend is kept meanwhile.
   */
  setScene(scene: NatureScene | null, seconds: number): void;
  start(): void;
  stop(fadeSeconds: number): void;
  dispose(fadeSeconds: number): void;
  state(): NatureState;
}

export type NatureTrims = Readonly<Partial<Record<NatureSourceId, number>>>;

/** The deepest a Mode may temper a source, dB. */
const MAX_TRIM_DB = 24;

interface Source {
  readonly id: NatureSourceId;
  readonly weight: GainNode;
  readonly trim: GainNode;
  readonly lifecycle: BloomLifecycle<NatureControls>;
  /** Whether its lifecycle is started (it may be fading in, sounding, or held). */
  started: boolean;
  /** Context time it lost its weight, while started without weight; null otherwise. */
  idleSince: number | null;
}

export function createNatureBus(
  context: BaseAudioContext,
  random: RandomSource,
  clock: ControlClock,
  worklets: boolean,
): NatureBus {
  const output = new GainNode(context, { gain: 0 });
  const highpass = new BiquadFilterNode(context, {
    type: 'highpass',
    frequency: INFRASONIC_CUT_HZ,
    // Web Audio gives a high-pass's Q in dB: this is Butterworth's 1/√2.
    Q: MAX_SHELVING_Q_DB,
  });
  output.connect(highpass);
  let blend: NatureBlend | null = null;
  let scene: NatureScene | null = null;
  let weights: NatureWeights = SILENT_WEIGHTS;
  let playing = false;
  let disposed = false;
  /** Blooms built so far, so each draws its own sub-stream in a fixed order. */
  let blooms = 0;

  const sources: Source[] = NATURE_SOURCES.flatMap((id) => {
    const build = BUILDERS[id];
    if (!build || !AVAILABLE_NATURE_SOURCES.has(id)) return [];
    const weight = new GainNode(context, { gain: 0 });
    const trim = new GainNode(context);
    weight.connect(trim);
    const lifecycle = createBloomLifecycle<NatureControls>(context, weight, (shell) => {
      const graph = build(context, random.fork(`${id}-${++blooms}`), shell, worklets);
      graph.controls.schedule(shell.startAt + LOOKAHEAD_SECONDS);
      return graph;
    });
    return [{ id, weight, trim, lifecycle, started: false, idleSince: null }];
  });
  const summing = connectSummed(
    context,
    sources.map(({ trim }) => trim),
    output,
  );

  /** What is heard: the scene where there is one, else the listener's blend. */
  const level = () => (scene ? scene.level : (blend?.level ?? 0));
  const heard = (source: Source) => playing && level() > 0 && weights[source.id] > 0;

  /** Glide every weight over `weightSeconds`, and the level over `levelSeconds`, to what is heard now. */
  function apply(weightSeconds: number, levelSeconds: number): void {
    weights = scene
      ? sceneWeights(scene.mix)
      : blend
        ? natureWeights(blend.x, blend.y)
        : SILENT_WEIGHTS;
    for (const source of sources) {
      smoothGainTo(source.weight.gain, weights[source.id], context, weightSeconds);
    }
    smoothGainTo(output.gain, levelToGain(level()), context, levelSeconds);
    reconcile();
  }

  /** Start what should sound now; mark what has lost its weight, to release after the hold. */
  function reconcile(): void {
    const now = context.currentTime;
    for (const source of sources) {
      if (heard(source)) {
        source.idleSince = null;
        if (!source.started) {
          source.started = true;
          source.lifecycle.start();
        }
      } else if (source.started && source.idleSince === null) {
        source.idleSince = now;
      }
    }
  }

  function stop(fadeSeconds: number): void {
    if (!playing) return;
    playing = false;
    for (const source of sources) {
      if (!source.started) continue;
      source.started = false;
      source.idleSince = null;
      source.lifecycle.stop(fadeSeconds);
    }
  }

  clock.every(() => {
    if (disposed) return;
    const now = context.currentTime;
    for (const source of sources) {
      if (
        source.started &&
        source.idleSince !== null &&
        now - source.idleSince >= RELEASE_HOLD_SECONDS
      ) {
        source.started = false;
        source.idleSince = null;
        source.lifecycle.stop(FADE_OUT_SECONDS);
      }
      for (const bloom of source.lifecycle.live) bloom.controls.schedule(now + LOOKAHEAD_SECONDS);
    }
  });

  return {
    output: highpass,
    setTrims(trims, seconds) {
      if (disposed) return;
      for (const source of sources) {
        const db = trims[source.id] ?? 0;
        const clamped = Number.isFinite(db) ? Math.max(-MAX_TRIM_DB, Math.min(0, db)) : 0;
        smoothGainTo(source.trim.gain, 10 ** (clamped / 20), context, seconds);
      }
    },
    set(next, atOnce) {
      if (disposed) return;
      const clamped = next === null ? null : clampNatureBlend(next);
      if (next !== null && clamped === null) return;
      blend = clamped;
      // Under a scene, the blend waits until the scene ends.
      if (!scene) {
        apply(atOnce ? 0 : WEIGHT_SMOOTHING_SECONDS, atOnce ? 0 : LEVEL_SMOOTHING_SECONDS);
      }
    },
    setScene(next, seconds) {
      if (disposed) return;
      if (next !== null && !Number.isFinite(next.level)) return;
      if (next === scene) return;
      scene = next === null ? null : { mix: next.mix, level: Math.min(1, Math.max(0, next.level)) };
      const glide = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
      apply(glide, glide);
    },
    start() {
      if (disposed || playing) return;
      playing = true;
      reconcile();
    },
    stop,
    dispose(fadeSeconds) {
      if (disposed) return;
      stop(fadeSeconds);
      disposed = true;
      for (const source of sources) source.lifecycle.dispose();
      afterAudioTime(context, fadeSeconds, () => {
        for (const node of [output, highpass, ...summing, ...sources.map(({ trim }) => trim)]) {
          node.disconnect();
        }
      });
    },
    state() {
      return {
        blend,
        scene,
        weights,
        sounding: sources.filter((source) => source.lifecycle.live.size > 0).map(({ id }) => id),
      };
    },
  };
}
