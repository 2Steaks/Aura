/**
 * Seeded Random source (architecture §7). All generative choices draw from one of these,
 * never from `Math.random`, so the same Seed gives a sample-identical render.
 */
export interface RandomSource {
  /** The Seed that fully determines this source's sequence. */
  readonly seed: number;
  /** Uniform float in [0, 1). */
  next(): number;
  /** Uniform float in [min, max). */
  range(min: number, max: number): number;
  /**
   * An independent sub-stream derived from this source's Seed and a stable label. It
   * doesn't depend on how much of the parent has been consumed, so adding a Layer never
   * shifts another Layer's sequence.
   */
  fork(label: string): RandomSource;
}

/** mulberry32: tiny, fast, good enough statistical quality for sound-design choices. */
function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** FNV-1a over the label, mixed with the parent Seed. */
function deriveSeed(seed: number, label: string): number {
  let hash = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < label.length; i++) {
    hash ^= label.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export function createRandomSource(seed: number): RandomSource {
  const normalisedSeed = seed >>> 0;
  const next = mulberry32(normalisedSeed);
  return {
    seed: normalisedSeed,
    next,
    range: (min, max) => min + (max - min) * next(),
    fork: (label) => createRandomSource(deriveSeed(normalisedSeed, label)),
  };
}

/** A fresh Seed for live use: drawn once per engine from the platform's crypto source. */
export function randomSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}
