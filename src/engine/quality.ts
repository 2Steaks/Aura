/**
 * Quality tiers (audio-engine ticket 10): how much the engine may spend. `full` is the sound
 * as designed. `reduced` is for low-powered devices (phones by default), where a glitch-free
 * render matters more than the last few voices: fewer pad voices, each with one panner instead
 * of two, sparser texture events, and the algorithmic room in place of the convolver (ADR
 * 0020), the engine's single largest cost. The listener hears a slightly thinner version of the
 * same soundscape, never a different one, and never crackle.
 *
 * Each limit takes effect where it can without a jump: the pads' voice pool at the next chord
 * change and their panning from each new voice, texture caps and rate from the next cue, the
 * room at the next start after silence.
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
  /**
   * Longest room the convolver builds, seconds (the decay time is shortened to fit). Applies
   * only when the convolver is the room: the algorithmic one costs the same at any length.
   */
  readonly reverbSeconds: number;
  /** The algorithmic room instead of the convolver, when its worklet is loaded (ADR 0020). */
  readonly algorithmicReverb: boolean;
  /**
   * Each pad voice's two oscillators get a panner each, a little either side of the voice's
   * place (true), or share one at its place (false: half the panners, slightly narrower).
   */
  readonly padPairPanning: boolean;
  /**
   * Play a rendered noise bed instead of live noise synthesis when one is available (ADR 0031):
   * the phone tier's Coloured noise, which carries its own room and costs almost nothing live.
   */
  readonly preRenderedNoise: boolean;
}

export const QUALITY_LIMITS: Readonly<Record<QualityTier, QualityLimits>> = {
  // The designed sound: the caps each Layer was built and measured with.
  full: {
    padVoices: 10,
    eventRate: 1,
    events: 4,
    tonalEvents: 2,
    reverbSeconds: 5,
    algorithmicReverb: false,
    padPairPanning: true,
    preRenderedNoise: false,
  },
  // Six voices hold a six-tone chord (the neutral shape at full density) and still cross-fade
  // through fast releases; half the events. The algorithmic room keeps the Soundscape's full
  // decay; where its worklet can't load, the convolver's room is capped at 2.5 s instead.
  reduced: {
    padVoices: 6,
    eventRate: 0.5,
    events: 2,
    tonalEvents: 1,
    reverbSeconds: 2.5,
    algorithmicReverb: true,
    padPairPanning: false,
    preRenderedNoise: true,
  },
};
