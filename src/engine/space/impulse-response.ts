/**
 * Procedural reverb impulse response (ADR 0006): a stereo room tail synthesised from the
 * seeded Random source and the Soundscape's space settings, so there are no audio asset
 * files and the same Seed always builds the same room.
 *
 * Shape, in time order:
 *   pre-delay (silence) → a few sparse early reflections over ~80 ms → a diffuse tail that
 *   fades in over ~40 ms and decays exponentially (−60 dB at `reverbSeconds`), darkening as
 *   it decays (a one-pole low-pass whose cutoff falls over the tail: highs die first, as in
 *   any real room) → a raised-cosine fade over the last part, so a tail truncated at the
 *   length cap ends softly rather than being gated.
 *
 * Left and right are mostly independent noise (width) with a shared component, so the
 * channels are partly correlated and the reverb survives a mono fold-down (architecture §11).
 * Each channel is normalised to unit energy: for broadband input, the wet signal comes out at
 * about the level it went in, so send levels mean the same thing whatever the room size.
 */
import type { RandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';

/** Longest IR the engine builds, seconds: convolution cost scales with length (architecture §11). */
export const MAX_IMPULSE_SECONDS = 5;

/** L/R correlation of the tail: wide, but a mono fold-down keeps most of the reverb. */
const CHANNEL_CORRELATION = 0.25;

const EARLY_REFLECTIONS = 7;
const EARLY_WINDOW_SECONDS = 0.08;
/**
 * Peak of the strongest early reflection relative to the tail's RMS where it begins: about
 * the height of the tail's own peaks, so reflections add definition without standing out.
 */
const EARLY_PEAK_RATIO = 3;
const ONSET_SECONDS = 0.04;
/** The last fraction of the IR fades out with a raised cosine. */
const END_FADE_FRACTION = 0.2;

/** The tail's brightness at its start, relative to the damping frequency, and at its end. */
const DAMPING_START_RATIO = 2;
const DAMPING_END_RATIO = 0.2;
const DAMPING_FLOOR_HZ = 300;

/** Seconds of IR for a space: the decay time plus pre-delay, capped. */
export function impulseSeconds(space: Soundscape['space']): number {
  return Math.min(MAX_IMPULSE_SECONDS, space.preDelaySeconds + space.reverbSeconds);
}

export function buildImpulseResponse(
  context: BaseAudioContext,
  random: RandomSource,
  space: Soundscape['space'],
): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.max(1, Math.round(impulseSeconds(space) * rate));
  const buffer = new AudioBuffer({ numberOfChannels: 2, length, sampleRate: rate });
  const preDelay = Math.round(space.preDelaySeconds * rate);
  const onset = Math.round(ONSET_SECONDS * rate);
  const endFade = Math.round(length * END_FADE_FRACTION);
  /** Amplitude decay per sample: −60 dB (×10⁻³) over `reverbSeconds`. */
  const decayPerSample = 10 ** (-3 / (space.reverbSeconds * rate));
  const own = Math.sqrt(1 - CHANNEL_CORRELATION);
  const shared = Math.sqrt(CHANNEL_CORRELATION);

  const startHz = Math.min(rate * 0.45, space.reverbDampingHz * DAMPING_START_RATIO);
  const endHz = Math.max(DAMPING_FLOOR_HZ, space.reverbDampingHz * DAMPING_END_RATIO);
  const tail = length - preDelay;

  // The shared component is drawn once and used by both channels.
  const common = Float32Array.from({ length }, () => random.range(-1, 1));
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    let filtered = 0;
    let envelope = 1;
    for (let i = preDelay; i < length; i++) {
      const t = i - preDelay;
      const noise = own * random.range(-1, 1) + shared * (common[i] ?? 0);
      // One-pole low-pass, cutoff falling exponentially from startHz to endHz over the tail.
      const cutoff = startHz * (endHz / startHz) ** (t / Math.max(1, tail));
      const coefficient = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
      filtered += coefficient * (noise - filtered);
      const fadeIn = t < onset ? 0.5 - 0.5 * Math.cos((Math.PI * t) / onset) : 1;
      const fromEnd = length - i;
      const fadeOut = fromEnd < endFade ? 0.5 - 0.5 * Math.cos((Math.PI * fromEnd) / endFade) : 1;
      data[i] = filtered * envelope * fadeIn * fadeOut;
      envelope *= decayPerSample;
    }
    // Sparse early reflections, alternating in sign, each a few samples wide so none is a
    // single-sample spike (which would read as a click on percussive material).
    const reference = rms(data, preDelay + onset, preDelay + onset + Math.round(0.05 * rate));
    for (let n = 0; n < EARLY_REFLECTIONS; n++) {
      const at = preDelay + Math.round(random.range(0.004, EARLY_WINDOW_SECONDS) * rate);
      const peak = EARLY_PEAK_RATIO * reference * random.range(0.3, 1) * (n % 2 === 0 ? 1 : -1);
      for (let k = -2; k <= 2; k++) {
        const index = at + k;
        if (index >= 0 && index < length) {
          data[index] = (data[index] ?? 0) + peak * (1 - Math.abs(k) / 3);
        }
      }
    }
    let energy = 0;
    for (const sample of data) energy += sample * sample;
    const scale = energy > 0 ? 1 / Math.sqrt(energy) : 0;
    for (let i = 0; i < length; i++) data[i] = (data[i] ?? 0) * scale;
  }
  return buffer;
}

function rms(data: Float32Array, from: number, to: number): number {
  const end = Math.min(data.length, to);
  let sum = 0;
  for (let i = from; i < end; i++) sum += (data[i] ?? 0) ** 2;
  return end > from ? Math.sqrt(sum / (end - from)) : 0;
}
