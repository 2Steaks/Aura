/**
 * Controlled randomness (architecture §7): shaped helpers over a seeded Random source, so
 * every generative decision is bounded, seeded and designed rather than uniform chance.
 * Raw `next()` sounds like randomness; these sound like intent.
 */
import type { Range } from '../range.ts';
import type { RandomSource } from './random-source.ts';

/**
 * A bounded random walk: each step moves by at most `maxStep` from the last value and
 * never leaves `bounds`. Reflects off a bound rather than sticking to it, so a walk
 * never sits pinned at an extreme.
 */
export interface RandomWalk {
  /** The current value, within bounds. */
  readonly value: number;
  /** Take one step and return the new value. */
  step(): number;
}

export function boundedRandomWalk(
  random: RandomSource,
  bounds: Range,
  maxStep: number,
  start = random.range(bounds.min, bounds.max),
): RandomWalk {
  const span = bounds.max - bounds.min;
  let value = Math.min(bounds.max, Math.max(bounds.min, start));
  return {
    get value() {
      return value;
    },
    step() {
      if (span <= 0) return value;
      let next = value + random.range(-maxStep, maxStep);
      // Reflect: overshoot past a bound comes back by the same amount.
      if (next > bounds.max) next = bounds.max - (next - bounds.max);
      if (next < bounds.min) next = bounds.min + (bounds.min - next);
      value = Math.min(bounds.max, Math.max(bounds.min, next));
      return value;
    },
  };
}

/**
 * Weighted choice that never picks the same option twice in a row (unless it is the only
 * option with weight). Returns indices into `weights`. Zero or negative weights are never
 * chosen; if every weight is zero, all options are treated as equal.
 */
export interface WeightedChooser {
  /** Index of the next choice. */
  next(): number;
}

export function weightedChoiceWithoutRepeat(
  random: RandomSource,
  weights: readonly number[],
): WeightedChooser {
  const positive = weights.map((weight) => (Number.isFinite(weight) && weight > 0 ? weight : 0));
  const usable = positive.some((weight) => weight > 0) ? positive : positive.map(() => 1);
  let last = -1;
  return {
    next() {
      const candidates = usable.map((weight, index) => (index === last ? 0 : weight));
      const total = candidates.reduce((sum, weight) => sum + weight, 0);
      // Only the last choice has weight: repeating it is the only option.
      if (total <= 0) return last;
      let target = random.next() * total;
      let chosen = candidates.length - 1;
      for (const [index, weight] of candidates.entries()) {
        if (target < weight) {
          chosen = index;
          break;
        }
        target -= weight;
      }
      last = chosen;
      return chosen;
    },
  };
}

/**
 * Smoothed value noise: random values at integer points of time (in units of
 * `periodSeconds`), joined by a smoothstep curve. Continuous with a continuous first
 * derivative, so a parameter following it glides rather than steps. Output in [-1, 1].
 * The sequence of control points is drawn lazily and kept, so `at(t)` is a pure
 * function of `t` for a given source and may be called in any order.
 */
export interface ValueNoise {
  at(seconds: number): number;
}

export function smoothedValueNoise(random: RandomSource, periodSeconds: number): ValueNoise {
  const points: number[] = [];
  const point = (index: number) => {
    while (points.length <= index) points.push(random.range(-1, 1));
    return points[index] ?? 0;
  };
  return {
    at(seconds) {
      const position = Math.max(0, seconds) / periodSeconds;
      const index = Math.floor(position);
      const fraction = position - index;
      const eased = fraction * fraction * (3 - 2 * fraction);
      const from = point(index);
      return from + (point(index + 1) - from) * eased;
    },
  };
}

/**
 * Intervals between events that never fall into a rhythm: each is drawn uniformly within
 * `range`, then pushed away from the previous one by at least `minimumDifference` of the
 * range's width, so two equal gaps in a row (the start of a pulse) can't happen.
 */
export interface JitteredIntervals {
  next(): number;
}

export const DEFAULT_MINIMUM_INTERVAL_DIFFERENCE = 0.15;

export function jitteredIntervals(
  random: RandomSource,
  range: Range,
  minimumDifference = DEFAULT_MINIMUM_INTERVAL_DIFFERENCE,
): JitteredIntervals {
  const width = range.max - range.min;
  const gap = width * minimumDifference;
  let last: number | null = null;
  return {
    next() {
      let interval = random.range(range.min, range.max);
      if (last !== null && width > 0 && Math.abs(interval - last) < gap) {
        // Move to the other side of the exclusion zone, wrapping within the range.
        const shifted = interval < last ? interval - gap : interval + gap;
        interval =
          shifted > range.max
            ? range.min + (shifted - range.max)
            : shifted < range.min
              ? range.max - (range.min - shifted)
              : shifted;
      }
      last = interval;
      return interval;
    },
  };
}
