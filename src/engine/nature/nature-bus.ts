/**
 * The Nature bus (ADR 0019): the listener's blend of outdoor sounds, beside the Layers. Each
 * available source is a Bloom lifecycle behind a weight gain, the weights come from the grid
 * (`grid.ts`), and the summed sources pass through one level gain.
 *
 *   source Bloom → weight gain (the grid's equal-power weight, gliding as the marker moves)
 *   → Mode trim (how the Mode tempers this source) ─┐
 *   … one per available source, summed in a fixed order …  ├→ level gain → output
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
import { levelToGain, smoothGainTo } from '../params/parameter.ts';
import type { RandomSource } from '../random/random-source.ts';
import {
  AVAILABLE_NATURE_SOURCES,
  clampNatureBlend,
  NATURE_SOURCES,
  natureWeights,
  SILENT_WEIGHTS,
  type NatureBlend,
  type NatureSourceId,
  type NatureWeights,
} from './grid.ts';
import { buildBirds } from './birds.ts';
import { buildBonfire } from './bonfire.ts';
import { buildBranches } from './branches.ts';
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
  branches: buildBranches,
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
const LOOKAHEAD_SECONDS = 2 * CONTROL_TICK_SECONDS + 1;

export interface NatureState {
  /** The blend as clamped, or null when nature is off. */
  readonly blend: NatureBlend | null;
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
  let blend: NatureBlend | null = null;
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

  const heard = (source: Source) =>
    playing && blend !== null && blend.level > 0 && weights[source.id] > 0;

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
    output,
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
      weights = blend ? natureWeights(blend.x, blend.y) : SILENT_WEIGHTS;
      for (const source of sources) {
        smoothGainTo(
          source.weight.gain,
          weights[source.id],
          context,
          atOnce ? 0 : WEIGHT_SMOOTHING_SECONDS,
        );
      }
      smoothGainTo(
        output.gain,
        levelToGain(blend?.level ?? 0),
        context,
        atOnce ? 0 : LEVEL_SMOOTHING_SECONDS,
      );
      reconcile();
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
        for (const node of [output, ...summing, ...sources.map(({ trim }) => trim)]) {
          node.disconnect();
        }
      });
    },
    state() {
      return {
        blend,
        weights,
        sounding: sources.filter((source) => source.lifecycle.live.size > 0).map(({ id }) => id),
      };
    },
  };
}
