/**
 * The port of numpy's generator against real numpy (ADR 0027): every stream in the fixtures, every
 * call in order, compared exactly. Regenerate with `python3 tools/manifest-player/rng-fixtures.py`.
 */
import { describe, expect, it } from 'vitest';
import fixtures from './fixtures/rng.json';
import { crc32, fusedMultiplyAdd, NumpyGenerator, rngFor } from './numpy-random.ts';

interface Call {
  readonly method: string;
  readonly args: readonly unknown[];
  readonly result: number | string;
}

function perform(rng: NumpyGenerator, { method, args }: Call): number | string {
  switch (method) {
    case 'next_uint64':
      return rng.nextUint64().toString();
    case 'random':
      return rng.random();
    case 'uniform':
      return rng.uniform(args[0] as number, args[1] as number);
    case 'integers':
      return rng.integers(args[0] as number, args[1] as number);
    case 'choice':
      return rng.choice(args[0] as number[]);
    case 'normal':
      return rng.normal(args[0] as number, args[1] as number);
    case 'exponential':
      return rng.exponential(args[0] as number);
    default:
      throw new Error(`no such call in the fixtures: ${method}`);
  }
}

describe('numpy generator port', () => {
  it.each(fixtures.cases.map((each) => [`${each.seed} ${each.keys.join(' ')}`, each] as const))(
    'matches numpy %s',
    (_, { seed, keys, calls }) => {
      const rng = new NumpyGenerator([BigInt(seed), ...keys.map((key) => crc32(String(key)))]);
      expect(calls.map((each) => perform(rng, each as Call))).toEqual(
        calls.map((each) => each.result),
      );
    },
  );

  it('rngFor is rng_for: the seed then each key hashed', () => {
    for (const { seed, keys, calls } of fixtures.cases.filter(
      (each) => Number(each.seed) < 2 ** 32,
    )) {
      expect(
        rngFor(Number(seed), ...keys)
          .nextUint64()
          .toString(),
      ).toBe(calls[0]?.result);
    }
  });

  it('fusedMultiplyAdd rounds once', () => {
    // 0.1 × 10 is just above 1; rounding the product first loses that.
    expect(0.1 * 10 - 1).toBe(0);
    expect(fusedMultiplyAdd(0.1, 10, -1)).toBe(5.551115123125783e-17);
    expect(fusedMultiplyAdd(3, 0, 2)).toBe(2);
    expect(fusedMultiplyAdd(3, 0.5, 0)).toBe(1.5);
  });

  it('crc32 is zlib.crc32 of the UTF-8 bytes', () => {
    expect(crc32('')).toBe(0);
    expect(crc32('123456789')).toBe(0xcbf43926);
    expect(crc32('segment')).toBe(0x1881f565);
    expect(crc32('ünïcode')).toBe(0x0ec954aa);
  });

  it.each(fixtures.long.map((each) => [`${each.kind} ${each.seed}`, each] as const))(
    'matches numpy over a long run of ziggurat draws (%s)',
    (_, { seed, keys, kind, draws }) => {
      const rng = new NumpyGenerator([BigInt(seed), ...keys.map((key) => crc32(String(key)))]);
      const ours = draws.map((_, i) => {
        const use = kind !== 'mixed' ? kind : i % 3 ? 'normal' : 'exponential';
        return use === 'normal' ? rng.standardNormal() : rng.standardExponential();
      });
      const first = ours.findIndex((value, i) => value !== draws[i]);
      expect(first, `first difference at draw ${first}`).toBe(-1);
    },
  );
});
