/**
 * Modulation bank: the shared sources of slow movement every Layer can draw on (spec: audio
 * engine, ticket 03). Each source is an audio-rate signal, so a Layer routes it to any
 * AudioParam through a depth gain and the movement is sample-smooth, whatever the main
 * thread is doing.
 *
 * | Source       | What it is                                   | Value                           |
 * | ------------ | -------------------------------------------- | ------------------------------- |
 * | `lfo-slow`   | Sine, 125–250 s period (÷ rate scale)        | ±1                              |
 * | `lfo-medium` | Sine, 40–80 s period (÷ rate scale)          | ±1                              |
 * | `drift-a`    | Smoothed value noise, 23 s points            | ±1                              |
 * | `drift-b`    | Smoothed value noise, 37 s points            | ±1                              |
 * | `brightness` | Bounded random walk, `variation.brightness`  | Offset from the range's centre, in brightness units (0–1 scale) |
 * | `swell`      | Bounded random walk, `variation.swellDb`     | Gain factor − 1 (add to a gain of 1) |
 *
 * The LFOs are native oscillators. The others are `ConstantSourceNode`s whose offset is
 * scheduled ahead by the control clock (ADR 0007): values on a fixed grid every
 * `GRID_SECONDS`, joined by linear ramps, scheduled up to `HORIZON_SECONDS` ahead. The values
 * depend only on the Seed and the grid, never on when a tick happens to run.
 *
 * Shared sources make Layers move *with* each other (the whole soundscape breathes and
 * brightens together) while each Layer routes them with its own depths and signs, so nothing
 * moves in lockstep. Everything a Layer routes is scaled by the Soundscape's `depthScale`.
 */
import type { ControlClock } from '../clock/control-clock.ts';
import { connectSummed } from '../mix.ts';
import { smoothTo } from '../params/parameter.ts';
import { boundedRandomWalk, smoothedValueNoise, type RandomWalk } from '../random/controlled.ts';
import type { RandomSource } from '../random/random-source.ts';
import type { Range } from '../range.ts';
import type { Soundscape, VariationRange } from '../soundscape/soundscape.ts';
import { sineLfo, type SineLfo } from './lfo.ts';

export type ModulationSourceId =
  'lfo-slow' | 'lfo-medium' | 'drift-a' | 'drift-b' | 'brightness' | 'swell';

/** One route in a Layer's routing table: a source, and how far it moves the target. */
export interface ModulationRoute {
  readonly source: ModulationSourceId;
  /** Target units per unit of source (e.g. cents per brightness unit, pan per ±1). */
  readonly depth: number;
}

/** A routed depth gain and its depth at movement 1, so a Layer can rescale it. */
export interface RoutedDepth {
  readonly gain: GainNode;
  readonly depth: number;
}

/** Slow movement the snapshot reports, for the visualisation (handoff 5). */
export interface MovementState {
  /** Where the slowest LFO is in its cycle, 0–1. */
  readonly phase: number;
  /** The brightness walk's current offset, brightness units. */
  readonly brightness: number;
  /** The swell walk's current level, dB. */
  readonly swellDb: number;
}

export interface ModulationBank {
  /**
   * A modulation signal from a routing table: each route through its own depth gain at
   * `depth × depthScale × scale`, several summed in a fixed order into one `output`. Connect
   * `output` to as many AudioParams as share this movement (each receives one connection).
   * Returns the depth gains, for rescaling, and every node created, for the caller to
   * disconnect with its own.
   */
  signal(
    routes: readonly ModulationRoute[],
    scale: number,
  ): {
    readonly output: AudioNode;
    readonly depths: readonly RoutedDepth[];
    readonly nodes: readonly AudioNode[];
  };
  /**
   * Follow a newly loaded Soundscape's rates, variation ranges and depth scale. `fresh`
   * (nothing is playing) restarts every source as a newly created engine would.
   */
  load(soundscape: Soundscape, fresh: boolean): void;
  movement(): MovementState;
  /**
   * Scale every source's output (the movement macro, ticket 08): 0 stills every route, 1 is
   * as designed. Gliding over `smoothingSeconds`. Routes only: nothing a Layer sets itself
   * (its pairs' beating) changes.
   */
  setDepth(factor: number, smoothingSeconds: number): void;
  /** Release every source after `fadeSeconds`. */
  dispose(fadeSeconds: number): void;
}

/** Grid spacing for the scheduled sources: slow enough that linear joins are inaudible. */
export const GRID_SECONDS = 4;
/** How far ahead scheduled sources are kept: comfortably more than any tick delay. */
export const HORIZON_SECONDS = 12;

const LFO_RATES_HZ: Record<'lfo-slow' | 'lfo-medium', Range> = {
  'lfo-slow': { min: 0.004, max: 0.008 },
  'lfo-medium': { min: 0.0125, max: 0.025 },
};
const DRIFT_POINT_SECONDS = { 'drift-a': 23, 'drift-b': 37 } as const;

interface ScheduledSource {
  readonly node: ConstantSourceNode;
  /** Value at grid point `k` (k = 0, 1, 2, …). */
  valueAt(k: number): number;
  /** Recent grid points, for reading the current value back. */
  readonly recent: { time: number; value: number }[];
}

/** Step a walk may take per grid interval for a Variation range. */
const stepFor = (range: VariationRange) => (range.maxChangePerMinute * GRID_SECONDS) / 60;
const centreOf = (range: Range) => (range.min + range.max) / 2;

export function createModulationBank(
  context: BaseAudioContext,
  random: RandomSource,
  clock: ControlClock,
  initial: Soundscape,
): ModulationBank {
  let soundscape = initial;
  /** Soundscapes loaded so far: each reload walks on a fresh sub-stream, never a replay. */
  let loads = 0;
  const origin = context.currentTime;
  const gridTime = (k: number) => origin + k * GRID_SECONDS;

  const lfos = recordOfLfos(context, random, initial.modulation.rateScale);

  // Walks start where the Seed puts them and move by at most their step per grid point.
  let brightnessWalk = boundedRandomWalk(
    random.fork('brightness'),
    initial.variation.brightness,
    stepFor(initial.variation.brightness),
  );
  let swellWalk = boundedRandomWalk(
    random.fork('swell'),
    initial.variation.swellDb,
    stepFor(initial.variation.swellDb),
  );
  /** Walk values drawn so far, by grid index, so each grid point is drawn exactly once. */
  const walked = (walk: () => RandomWalk) => {
    const values: number[] = [];
    return (k: number) => {
      while (values.length <= k) values.push(values.length === 0 ? walk().value : walk().step());
      return values[k] ?? 0;
    };
  };
  const freshNoise = () => ({
    'drift-a': smoothedValueNoise(random.fork('drift-a'), DRIFT_POINT_SECONDS['drift-a']),
    'drift-b': smoothedValueNoise(random.fork('drift-b'), DRIFT_POINT_SECONDS['drift-b']),
  });
  let noise = freshNoise();
  /** Drift is read on a time axis stretched by the rate scale (faster = more points per minute). */
  let driftTime = 0;
  let driftTimeAt = 0;
  const driftAt = (id: 'drift-a' | 'drift-b') => (k: number) =>
    noise[id].at(driftTime + (k - driftTimeAt) * GRID_SECONDS * soundscape.modulation.rateScale);

  let brightnessAt = walked(() => brightnessWalk);
  let swellAt = walked(() => swellWalk);
  const scheduled: Record<'drift-a' | 'drift-b' | 'brightness' | 'swell', ScheduledSource> = {
    'drift-a': scheduledSource(context, driftAt('drift-a')),
    'drift-b': scheduledSource(context, driftAt('drift-b')),
    brightness: scheduledSource(
      context,
      (k) => brightnessAt(k) - centreOf(soundscape.variation.brightness),
    ),
    swell: scheduledSource(context, (k) => 10 ** (swellAt(k) / 20) - 1),
  };

  /** The next grid point not yet scheduled (shared by every scheduled source). */
  let nextPoint = 0;
  function extend(): void {
    while (gridTime(nextPoint) <= context.currentTime + HORIZON_SECONDS) {
      const time = gridTime(nextPoint);
      for (const source of Object.values(scheduled)) {
        const value = source.valueAt(nextPoint);
        if (nextPoint === 0) source.node.offset.setValueAtTime(value, time);
        else source.node.offset.linearRampToValueAtTime(value, time);
        source.recent.push({ time, value });
        if (source.recent.length > 8) source.recent.shift();
      }
      nextPoint++;
    }
  }
  clock.every(extend);

  const sources: Record<ModulationSourceId, AudioScheduledSourceNode> = {
    'lfo-slow': lfos['lfo-slow'].node,
    'lfo-medium': lfos['lfo-medium'].node,
    'drift-a': scheduled['drift-a'].node,
    'drift-b': scheduled['drift-b'].node,
    brightness: scheduled.brightness.node,
    swell: scheduled.swell.node,
  };
  // Each source reaches its routes through a depth gain: the movement macro's one control.
  const outputs = Object.fromEntries(
    (Object.entries(sources) as [ModulationSourceId, AudioScheduledSourceNode][]).map(
      ([id, node]) => {
        const depth = new GainNode(context, { gain: 1 });
        node.connect(depth);
        return [id, depth];
      },
    ),
  ) as Record<ModulationSourceId, GainNode>;
  for (const node of Object.values(sources)) node.start(origin);

  /** Linear interpolation of a scheduled source's recent points at `time`. */
  function readBack(source: ScheduledSource, time: number): number {
    const points = source.recent;
    for (let i = points.length - 1; i > 0; i--) {
      const after = points[i];
      const before = points[i - 1];
      if (before && after && before.time <= time) {
        const t = Math.min(1, (time - before.time) / (after.time - before.time));
        return before.value + (after.value - before.value) * t;
      }
    }
    return points[0]?.value ?? 0;
  }

  return {
    signal(routes, scale) {
      const depths = routes.map(({ source, depth }) => {
        const gain = new GainNode(context, {
          gain: depth * soundscape.modulation.depthScale * scale,
        });
        outputs[source].connect(gain);
        return { gain, depth: depth * soundscape.modulation.depthScale };
      });
      const gains = depths.map(({ gain }) => gain);
      const [first, ...rest] = gains;
      if (!first) throw new Error('A modulation signal needs at least one route.');
      if (rest.length === 0) return { output: first, depths, nodes: gains };
      // Summed in a fixed order (see mix.ts), ending in one node to fan out from.
      const output = new GainNode(context);
      const sums = connectSummed(context, gains, output);
      return { output, depths, nodes: [...gains, ...sums, output] };
    },
    load(next, fresh) {
      if (fresh) {
        // Exactly as at creation, from this moment.
        soundscape = next;
        loads = 0;
        brightnessWalk = boundedRandomWalk(
          random.fork('brightness'),
          next.variation.brightness,
          stepFor(next.variation.brightness),
        );
        swellWalk = boundedRandomWalk(
          random.fork('swell'),
          next.variation.swellDb,
          stepFor(next.variation.swellDb),
        );
        brightnessAt = walked(() => brightnessWalk);
        swellAt = walked(() => swellWalk);
        noise = freshNoise();
        driftTime = 0;
        driftTimeAt = 0;
        for (const source of Object.values(scheduled)) {
          source.node.offset.cancelScheduledValues(0);
          source.recent.length = 0;
        }
        for (const id of ['lfo-slow', 'lfo-medium'] as const) {
          const lfo = lfos[id];
          lfo.node.frequency.setValueAtTime(
            lfo.rate * next.modulation.rateScale,
            context.currentTime,
          );
        }
        nextPoint = 0;
        extend();
        return;
      }
      if (next === soundscape) return;
      // Keep the drift continuous across a change of rate: re-anchor its time axis here.
      driftTime += (nextPoint - driftTimeAt) * GRID_SECONDS * soundscape.modulation.rateScale;
      driftTimeAt = nextPoint;
      soundscape = next;
      loads++;
      // Walks continue from where they are, inside the new ranges, at the new rates.
      const fromBrightness = brightnessAt(nextPoint - 1);
      const fromSwell = swellAt(nextPoint - 1);
      brightnessWalk = boundedRandomWalk(
        random.fork(`brightness-${loads}`),
        next.variation.brightness,
        stepFor(next.variation.brightness),
        fromBrightness,
      );
      swellWalk = boundedRandomWalk(
        random.fork(`swell-${loads}`),
        next.variation.swellDb,
        stepFor(next.variation.swellDb),
        fromSwell,
      );
      for (const id of ['lfo-slow', 'lfo-medium'] as const) {
        const lfo = lfos[id];
        lfo.node.frequency.setTargetAtTime(
          lfo.rate * next.modulation.rateScale,
          context.currentTime,
          GRID_SECONDS / 3,
        );
      }
    },
    movement() {
      const now = context.currentTime;
      const slow = lfos['lfo-slow'];
      const cycles = slow.rate * soundscape.modulation.rateScale * (now - origin);
      const phase = (((cycles + slow.phase / (2 * Math.PI)) % 1) + 1) % 1;
      const swellFactor = readBack(scheduled.swell, now) + 1;
      return {
        phase,
        brightness: readBack(scheduled.brightness, now),
        swellDb: 20 * Math.log10(Math.max(swellFactor, 1e-6)),
      };
    },
    setDepth(factor, smoothingSeconds) {
      for (const depth of Object.values(outputs)) {
        smoothTo(depth.gain, factor, context, smoothingSeconds);
      }
    },
    dispose(fadeSeconds) {
      const end = context.currentTime + fadeSeconds;
      const all = Object.values(sources);
      for (const source of all) source.stop(end);
      const [first] = all;
      if (first) {
        first.onended = () => {
          for (const source of all) source.disconnect();
          for (const depth of Object.values(outputs)) depth.disconnect();
        };
      }
    },
  };
}

function recordOfLfos(
  context: BaseAudioContext,
  random: RandomSource,
  rateScale: number,
): Record<'lfo-slow' | 'lfo-medium', SineLfo> {
  const make = (id: 'lfo-slow' | 'lfo-medium') => {
    const range = LFO_RATES_HZ[id];
    const stream = random.fork(id);
    const lfo = sineLfo(context, stream, stream.range(range.min, range.max));
    lfo.node.frequency.value = lfo.rate * rateScale;
    return lfo;
  };
  return { 'lfo-slow': make('lfo-slow'), 'lfo-medium': make('lfo-medium') };
}

function scheduledSource(
  context: BaseAudioContext,
  valueAt: (k: number) => number,
): ScheduledSource {
  return { node: new ConstantSourceNode(context, { offset: 0 }), valueAt, recent: [] };
}
