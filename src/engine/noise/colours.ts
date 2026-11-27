/**
 * Coloured noise generators, shared by the AudioWorklet processor and the buffer fallback so
 * both make the same sound (spec: audio engine, ticket 05). Pure and allocation-free per
 * sample: the worklet calls them on the audio thread.
 *
 * White noise is never output raw: it only feeds the colour filters.
 * - **Pink** (−3 dB/octave, equal energy per octave): Paul Kellet's refined filter, a sum of
 *   first-order low-passes. Rain- and air-like.
 * - **Brown** (−6 dB/octave): a leaky integrator of white noise. Wind- and surf-like, and
 *   leaky so it never wanders off into DC.
 *
 * Each stereo stream mixes a shared white source into both channels, so the noise is wide
 * but partly correlated and survives a mono fold-down (architecture §11).
 */

export type NoiseColour = 'pink' | 'brown';

/** L/R correlation of every stream: wide, yet loses only ~1.5 dB folded to mono. */
export const NOISE_CHANNEL_CORRELATION = 0.4;

/** mulberry32, inlined so the worklet has no dependencies. Uniform in [-1, 1). */
export function whiteNoise(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
}

/** A colour filter fed one white sample at a time. Output RMS ≈ 0.1 for full-scale white. */
export function colourFilter(colour: NoiseColour): (white: number) => number {
  if (colour === 'brown') {
    let state = 0;
    return (white) => {
      state = (state + 0.02 * white) / 1.02;
      return state * 1.1;
    };
  }
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  return (white) => {
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
    return pink * 0.03;
  };
}

/** A stereo coloured-noise stream: call `next` once per frame, then read `left`/`right`. */
export interface StereoNoise {
  next(): void;
  left: number;
  right: number;
}

export function stereoNoise(colour: NoiseColour, seed: number): StereoNoise {
  const own = Math.sqrt(1 - NOISE_CHANNEL_CORRELATION);
  const shared = Math.sqrt(NOISE_CHANNEL_CORRELATION);
  const whiteLeft = whiteNoise(seed);
  const whiteRight = whiteNoise(seed ^ 0x9e3779b9);
  const whiteShared = whiteNoise(seed ^ 0x85ebca6b);
  const filterLeft = colourFilter(colour);
  const filterRight = colourFilter(colour);
  const stream: StereoNoise = {
    left: 0,
    right: 0,
    next() {
      const common = shared * whiteShared();
      stream.left = filterLeft(own * whiteLeft() + common);
      stream.right = filterRight(own * whiteRight() + common);
    },
  };
  return stream;
}
