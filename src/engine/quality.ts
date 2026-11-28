/**
 * Quality tiers (audio-engine ticket 10): how much the engine may spend. `full` is the sound
 * as designed. `reduced` is for low-powered devices, where a glitch-free render matters more
 * than the last few voices: fewer pad voices, sparser texture events and a shorter room. The
 * listener hears a slightly thinner, drier version of the same soundscape, never a different
 * one, and never crackle.
 *
 * Each limit takes effect where it can without a jump: the pads' voice pool at the next chord
 * change, texture caps and rate from the next cue, the room at the next start after silence.
 */

export const QUALITY_TIERS = ['full', 'reduced'] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export const DEFAULT_QUALITY_TIER: QualityTier = 'full';

export function isQualityTier(value: string): value is QualityTier {
  return (QUALITY_TIERS as readonly string[]).includes(value);
}

/** What a tier allows. */
export interface QualityLimits {
  /** Pad voices in the pool (two oscillators each). */
  readonly padVoices: number;
  /** Factor on the texture event rate (after the density macro). */
  readonly eventRate: number;
  /** Texture events sounding at once, and how many of those may use an oscillator. */
  readonly events: number;
  readonly tonalEvents: number;
  /** Longest room the reverb builds, seconds (the decay time is shortened to fit). */
  readonly reverbSeconds: number;
}

export const QUALITY_LIMITS: Readonly<Record<QualityTier, QualityLimits>> = {
  // The designed sound: the caps each Layer was built and measured with.
  full: { padVoices: 10, eventRate: 1, events: 4, tonalEvents: 2, reverbSeconds: 5 },
  // Six voices hold a six-tone chord (the neutral shape at full density) and still cross-fade
  // through fast releases; half the events; a room of at most 2.5 s, half the convolution.
  reduced: { padVoices: 6, eventRate: 0.5, events: 2, tonalEvents: 1, reverbSeconds: 2.5 },
};
