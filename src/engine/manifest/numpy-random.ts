/**
 * numpy's random Generator, ported bit for bit (ADR 0027): `SeedSequence` feeding `PCG64`, and the
 * Generator methods the soundscape-skills engine draws its decisions from. The same seed and keys
 * give the same numbers as `np.random.default_rng`, so a piece's segments, offsets and drift points
 * land where the Python engine put them. Held to real numpy by `numpy-random.test.ts`.
 *
 * `normal` and `exponential` follow numpy's ziggurat (`distributions.c`, tables in
 * `numpy-ziggurat.ts`), which event layers draw from (manifest-player ticket 10).
 */
import { EXP_R, FE, FI, KE, KI, NOR_INV_R, NOR_R, WE, WI } from './numpy-ziggurat.ts';

const MASK32 = 0xffffffffn;
const MASK64 = (1n << 64n) - 1n;
const MASK128 = (1n << 128n) - 1n;

/** PCG64's 128-bit multiplier (PCG_DEFAULT_MULTIPLIER_128). */
const PCG_MULTIPLIER = (0x2360ed051fc65da4n << 64n) | 0x4385df649fccf645n;

// SeedSequence's hashing constants (numpy/random/bit_generator.pyx).
const INIT_A = 0x43b0d7e5;
const MULT_A = 0x931e8875;
const INIT_B = 0x8b51f9dd;
const MULT_B = 0x58f38ded;
const MIX_MULT_L = 0xca01f9dd;
const MIX_MULT_R = 0x4973f715;
const XSHIFT = 16;
const POOL_SIZE = 4;

/** A non-negative integer as numpy coerces it: little-endian 32-bit words, `[0]` for zero. */
function toWords(value: bigint): number[] {
  if (value < 0n) throw new RangeError('SeedSequence entropy must be non-negative');
  if (value === 0n) return [0];
  const words: number[] = [];
  for (let rest = value; rest > 0n; rest >>= 32n) words.push(Number(rest & MASK32));
  return words;
}

/** The 128-bit pool `SeedSequence(entropy)` mixes its entropy into. */
function mixEntropy(entropy: readonly number[]): Uint32Array {
  let hashConst = INIT_A;
  const hashmix = (input: number): number => {
    let value = (input ^ hashConst) >>> 0;
    hashConst = Math.imul(hashConst, MULT_A) >>> 0;
    value = Math.imul(value, hashConst) >>> 0;
    return (value ^ (value >>> XSHIFT)) >>> 0;
  };
  const mix = (x: number, y: number): number => {
    const result = (Math.imul(MIX_MULT_L, x) - Math.imul(MIX_MULT_R, y)) >>> 0;
    return (result ^ (result >>> XSHIFT)) >>> 0;
  };
  const pool = new Uint32Array(POOL_SIZE);
  for (let i = 0; i < POOL_SIZE; i++) pool[i] = hashmix(entropy[i] ?? 0);
  for (let source = 0; source < POOL_SIZE; source++) {
    for (let target = 0; target < POOL_SIZE; target++) {
      if (source !== target) pool[target] = mix(pool[target] ?? 0, hashmix(pool[source] ?? 0));
    }
  }
  for (let source = POOL_SIZE; source < entropy.length; source++) {
    for (let target = 0; target < POOL_SIZE; target++) {
      pool[target] = mix(pool[target] ?? 0, hashmix(entropy[source] ?? 0));
    }
  }
  return pool;
}

/** `SeedSequence.generate_state(words, np.uint32)`. */
function generateState(pool: Uint32Array, words: number): Uint32Array {
  let hashConst = INIT_B;
  const state = new Uint32Array(words);
  for (let i = 0; i < words; i++) {
    let value = ((pool[i % POOL_SIZE] ?? 0) ^ hashConst) >>> 0;
    hashConst = Math.imul(hashConst, MULT_B) >>> 0;
    value = Math.imul(value, hashConst) >>> 0;
    state[i] = (value ^ (value >>> XSHIFT)) >>> 0;
  }
  return state;
}

/** A finite double as an exact `mantissa × 2^exponent`. */
function exactParts(value: number): { mantissa: bigint; exponent: number } {
  if (!Number.isFinite(value)) throw new RangeError('fusedMultiplyAdd needs finite numbers');
  const view = new DataView(new ArrayBuffer(8));
  view.setFloat64(0, value);
  const bits = view.getBigUint64(0);
  const biased = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & ((1n << 52n) - 1n);
  const magnitude = biased === 0 ? fraction : fraction | (1n << 52n);
  return {
    mantissa: bits >> 63n ? -magnitude : magnitude,
    exponent: (biased === 0 ? 1 : biased) - 1075,
  };
}

/** `a × b + c` rounded once, as a hardware fused multiply-add does (normal results only). */
export function fusedMultiplyAdd(a: number, b: number, c: number): number {
  // A zero term needs no exact sum (and its exponent would scale everything out of range).
  if (a === 0 || b === 0) return a * b + c;
  if (c === 0) return a * b;
  const x = exactParts(a);
  const y = exactParts(b);
  const z = exactParts(c);
  const productExponent = x.exponent + y.exponent;
  const exponent = Math.min(productExponent, z.exponent);
  const sum =
    ((x.mantissa * y.mantissa) << BigInt(productExponent - exponent)) +
    (z.mantissa << BigInt(z.exponent - exponent));
  // Number(bigint) rounds to nearest, ties to even; scaling by a power of two is then exact.
  return Number(sum) * 2 ** exponent;
}

/** Python's `zlib.crc32` of a string's UTF-8 bytes, unsigned. */
export function crc32(text: string): number {
  let crc = 0xffffffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** numpy's `Generator(PCG64(SeedSequence(entropy)))`. */
export class NumpyGenerator {
  private state = 0n;
  private readonly increment: bigint;
  /** PCG64 hands out 32-bit draws in pairs: the high half of a 64-bit draw waits here. */
  private buffered: number | null = null;

  constructor(entropy: readonly (number | bigint)[]) {
    const words = entropy.flatMap((each) => toWords(BigInt(each)));
    const s = generateState(mixEntropy(words), 8);
    // generate_state(4, uint64): little-endian pairs of words; PCG64 takes the first two as the
    // seed and the last two as the increment, high word first.
    const u64 = (i: number) => (BigInt(s[2 * i + 1] ?? 0) << 32n) | BigInt(s[2 * i] ?? 0);
    const seed = (u64(0) << 64n) | u64(1);
    const sequence = (u64(2) << 64n) | u64(3);
    this.increment = ((sequence << 1n) | 1n) & MASK128;
    this.step();
    this.state = (this.state + seed) & MASK128;
    this.step();
  }

  private step(): void {
    this.state = (this.state * PCG_MULTIPLIER + this.increment) & MASK128;
  }

  /** PCG64's next 64-bit output (XSL-RR). */
  nextUint64(): bigint {
    this.step();
    const rotation = this.state >> 122n;
    const xored = ((this.state >> 64n) ^ this.state) & MASK64;
    return ((xored >> rotation) | (xored << ((64n - rotation) & 63n))) & MASK64;
  }

  /** PCG64's next 32-bit output: the low half of a fresh 64-bit draw, then its high half. */
  nextUint32(): number {
    if (this.buffered !== null) {
      const high = this.buffered;
      this.buffered = null;
      return high;
    }
    const next = this.nextUint64();
    this.buffered = Number(next >> 32n);
    return Number(next & MASK32);
  }

  /** `Generator.random()`: a double in [0, 1) from the top 53 bits. */
  random(): number {
    return Number(this.nextUint64() >> 11n) * (1 / 9007199254740992);
  }

  /**
   * `Generator.uniform(low, high)`. numpy's C computes `low + range * x`, and on arm64 (where the
   * pieces are rendered) the compiler fuses it into one rounding; x86-64 builds round twice and can
   * differ in the last bit. Fused here, to match the machine the fixtures and renders come from.
   */
  uniform(low: number, high: number): number {
    return fusedMultiplyAdd(high - low, this.random(), low);
  }

  /**
   * `Generator.standard_normal()`: numpy's 256-layer ziggurat (`random_standard_normal`). Its
   * multiply-adds are fused, as numpy's are on arm64 (see `uniform`).
   */
  standardNormal(): number {
    for (;;) {
      let r = this.nextUint64();
      const idx = Number(r & 0xffn);
      r >>= 8n;
      const negative = (r & 1n) === 1n;
      const rabs = (r >> 1n) & 0x000fffffffffffffn;
      const x = (negative ? -1 : 1) * Number(rabs) * (WI[idx] as number);
      if (Number(rabs) < (KI[idx] as number)) return x;
      if (idx === 0) {
        for (;;) {
          const xx = -NOR_INV_R * Math.log1p(-this.random());
          const yy = -Math.log1p(-this.random());
          if (yy + yy > xx * xx) return ((rabs >> 8n) & 1n) === 1n ? -(NOR_R + xx) : NOR_R + xx;
        }
      }
      const f0 = FI[idx - 1] as number;
      const f1 = FI[idx] as number;
      if (fusedMultiplyAdd(f0 - f1, this.random(), f1) < Math.exp(-0.5 * x * x)) return x;
    }
  }

  /** `Generator.normal(loc, scale)`: `loc + scale × standard_normal`, fused. */
  normal(loc: number, scale: number): number {
    return fusedMultiplyAdd(scale, this.standardNormal(), loc);
  }

  /** `Generator.standard_exponential()`: numpy's ziggurat (`random_standard_exponential`). */
  standardExponential(): number {
    for (;;) {
      let ri = this.nextUint64() >> 3n;
      const idx = Number(ri & 0xffn);
      ri >>= 8n;
      const r = Number(ri);
      const x = r * (WE[idx] as number);
      if (r < (KE[idx] as number)) return x;
      if (idx === 0) return EXP_R - Math.log1p(-this.random());
      const f0 = FE[idx - 1] as number;
      const f1 = FE[idx] as number;
      if (fusedMultiplyAdd(f0 - f1, this.random(), f1) < Math.exp(-x)) return x;
      // else draw again, as numpy's tail-call does
    }
  }

  /** `Generator.exponential(scale)`: `scale × standard_exponential`. */
  exponential(scale: number): number {
    return scale * this.standardExponential();
  }

  /** `Generator.integers(low, high)`: an int64 in [low, high), by numpy's Lemire method. */
  integers(low: number, high: number): number {
    if (!Number.isSafeInteger(low) || !Number.isSafeInteger(high) || high <= low) {
      throw new RangeError(`integers(${low}, ${high}): need safe integers with low < high`);
    }
    const range = BigInt(high - 1 - low);
    return low + Number(this.bounded(range));
  }

  /** `Generator.choice(items)`. */
  choice<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('choice of an empty list');
    return items[this.integers(0, items.length)] as T;
  }

  /** `random_bounded_uint64_fill` for one value: uniform in [0, range]. */
  private bounded(range: bigint): bigint {
    if (range === 0n) return 0n;
    if (range <= MASK32) {
      if (range === MASK32) return BigInt(this.nextUint32());
      const exclusive = range + 1n;
      let m = BigInt(this.nextUint32()) * exclusive;
      let leftover = m & MASK32;
      if (leftover < exclusive) {
        const threshold = (MASK32 - range) % exclusive;
        while (leftover < threshold) {
          m = BigInt(this.nextUint32()) * exclusive;
          leftover = m & MASK32;
        }
      }
      return m >> 32n;
    }
    if (range === MASK64) return this.nextUint64();
    const exclusive = range + 1n;
    let m = this.nextUint64() * exclusive;
    let leftover = m & MASK64;
    if (leftover < exclusive) {
      const threshold = (MASK64 - range) % exclusive;
      while (leftover < threshold) {
        m = this.nextUint64() * exclusive;
        leftover = m & MASK64;
      }
    }
    return m >> 64n;
  }
}

/**
 * soundscape-skills' `rng_for(seed, *keys)`: an independent stream per seed and keys, each key
 * hashed as `zlib.crc32(str(key))`.
 */
export function rngFor(seed: number, ...keys: readonly (string | number)[]): NumpyGenerator {
  return new NumpyGenerator([seed, ...keys.map((key) => crc32(String(key)))]);
}
