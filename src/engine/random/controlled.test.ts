/**
 * Controlled-randomness helpers: pure functions of a seeded Random source, so they are
 * checked directly over many draws rather than through rendered audio.
 */
import { describe, expect, it } from 'vitest';
import {
  boundedRandomWalk,
  jitteredIntervals,
  smoothedValueNoise,
  weightedChoiceWithoutRepeat,
} from './controlled.ts';
import { createRandomSource } from './random-source.ts';

const DRAWS = 5000;
const random = () => createRandomSource(42);

describe('bounded random walk', () => {
  it('never leaves its bounds and never steps further than the maximum step', () => {
    const walk = boundedRandomWalk(random(), { min: 0.2, max: 0.6 }, 0.05);
    let previous = walk.value;
    for (let i = 0; i < DRAWS; i++) {
      const value = walk.step();
      expect(value).toBeGreaterThanOrEqual(0.2);
      expect(value).toBeLessThanOrEqual(0.6);
      expect(Math.abs(value - previous)).toBeLessThanOrEqual(0.05 + 1e-12);
      previous = value;
    }
  });

  it('wanders across its whole range rather than sticking near the start or a bound', () => {
    const walk = boundedRandomWalk(random(), { min: 0, max: 1 }, 0.05, 0.5);
    const values = Array.from({ length: DRAWS }, () => walk.step());
    expect(Math.min(...values)).toBeLessThan(0.1);
    expect(Math.max(...values)).toBeGreaterThan(0.9);
    const atBound = values.filter((value) => value === 0 || value === 1).length;
    expect(atBound / DRAWS).toBeLessThan(0.01);
  });

  it('is reproducible for a Seed', () => {
    const a = boundedRandomWalk(random(), { min: 0, max: 1 }, 0.1);
    const b = boundedRandomWalk(random(), { min: 0, max: 1 }, 0.1);
    for (let i = 0; i < 100; i++) expect(a.step()).toBe(b.step());
  });
});

describe('weighted choice without immediate repeats', () => {
  it('never picks the same option twice in a row', () => {
    const chooser = weightedChoiceWithoutRepeat(random(), [5, 1, 1]);
    let last = -1;
    for (let i = 0; i < DRAWS; i++) {
      const choice = chooser.next();
      expect(choice).not.toBe(last);
      last = choice;
    }
  });

  it('follows the weights, and never picks a zero-weight option', () => {
    const chooser = weightedChoiceWithoutRepeat(random(), [3, 1, 0, 1]);
    const counts = [0, 0, 0, 0];
    for (let i = 0; i < DRAWS; i++) {
      const choice = chooser.next();
      counts[choice] = (counts[choice] ?? 0) + 1;
    }
    const [heavy = 0, a = 0, zero, b = 1] = counts;
    expect(zero).toBe(0);
    // The heaviest option leads, the two equal ones come out about even.
    expect(heavy).toBeGreaterThan(a);
    expect(a / b).toBeGreaterThan(0.8);
    expect(a / b).toBeLessThan(1.25);
  });

  it('repeats only when one option is all there is, and treats all-zero weights as equal', () => {
    const only = weightedChoiceWithoutRepeat(random(), [0, 2, 0]);
    expect([only.next(), only.next(), only.next()]).toEqual([1, 1, 1]);
    const flat = weightedChoiceWithoutRepeat(random(), [0, 0]);
    expect(new Set(Array.from({ length: 20 }, () => flat.next()))).toEqual(new Set([0, 1]));
  });
});

describe('smoothed value noise', () => {
  it('stays within ±1 and moves continuously (no jumps between nearby times)', () => {
    const noise = smoothedValueNoise(random(), 10);
    let previous = noise.at(0);
    for (let t = 0.01; t < 600; t += 0.01) {
      const value = noise.at(t);
      expect(Math.abs(value)).toBeLessThanOrEqual(1);
      // Steepest possible slope: 2 (full swing) × 1.5 (smoothstep) per period.
      expect(Math.abs(value - previous)).toBeLessThan((3 / 10) * 0.01 + 1e-9);
      previous = value;
    }
  });

  it('gives the same value for a time whatever order times are asked in', () => {
    const forwards = smoothedValueNoise(random(), 5);
    const backwards = smoothedValueNoise(random(), 5);
    const times = [0, 3.3, 17.1, 42, 99.9];
    const expected = times.map((t) => forwards.at(t));
    const actual = [...times].reverse().map((t) => backwards.at(t));
    expect(actual.reverse()).toEqual(expected);
  });
});

describe('jittered intervals', () => {
  it('stays within its range and never repeats a gap closely enough to start a pulse', () => {
    const range = { min: 8, max: 20 };
    const intervals = jitteredIntervals(random(), range);
    let last: number | null = null;
    for (let i = 0; i < DRAWS; i++) {
      const interval = intervals.next();
      expect(interval).toBeGreaterThanOrEqual(range.min);
      expect(interval).toBeLessThanOrEqual(range.max);
      if (last !== null) expect(Math.abs(interval - last)).toBeGreaterThanOrEqual(0.15 * 12 - 1e-9);
      last = interval;
    }
  });
});
