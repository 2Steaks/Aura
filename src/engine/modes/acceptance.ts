/**
 * Each Mode's acceptance profile (QA, handoff 7, ticket 03): the measurable bounds its sound
 * must stay within, at its defaults and anywhere the listener can take the controls. Kept beside
 * the Mode definitions so sound design and QA share one source of truth; the numbers start from
 * the measurements in `.scratch/sound-design/mode-measurements.md` with headroom for the
 * controls' reach, and tighten after the listening pass (handoff 8).
 *
 * Band shares are of the total energy: sub below 60 Hz, infrasonic below 25 Hz (wasted on every
 * speaker), high above 4 kHz. Limiter engagement is the share of readings with the safety
 * limiter pulling more than half a dB: gain staging, not the limiter, keeps levels safe.
 */
import { loudnessRange } from './loudness.ts';
import type { ModeId } from './mode.ts';

export interface AcceptanceProfile {
  /** Integrated loudness at the Mode's defaults, LUFS. */
  readonly loudnessLufs: { readonly min: number; readonly max: number };
  /** True-peak ceiling anywhere in the controls' range, dBFS. */
  readonly maxTruePeakDbfs: number;
  /** True-peak ceiling at the defaults, dBFS: the designed headroom. */
  readonly defaultTruePeakDbfs: number;
  readonly maxSubShare: number;
  readonly maxInfrasonicShare: number;
  readonly maxHighShare: number;
  /** Share of limiter readings above half a dB of reduction, anywhere in the range. */
  readonly maxLimiterEngagement: number;
  /**
   * The Mode's spectral envelope (refinement, handoff 8, ticket 04), in the listening bands:
   * presence (2–5 kHz) is where harshness lives; sub against low-mid is boom against warmth;
   * the low band's ceiling guards against the crowding the baseline found (60–250 Hz holding
   * most of the energy), pending the listening pass that decides how to open it up.
   */
  readonly envelope: {
    readonly maxPresenceShare: number;
    readonly maxSubToLowMid: number;
    readonly maxLowShare: number;
  };
}

const COMMON = {
  maxTruePeakDbfs: -1,
  defaultTruePeakDbfs: -5,
  maxSubShare: 0.15,
  maxInfrasonicShare: 0.005,
  maxLimiterEngagement: 0.05,
} as const;

export const ACCEPTANCE: Readonly<Record<ModeId, AcceptanceProfile>> = {
  'deep-focus': {
    ...COMMON,
    loudnessLufs: loudnessRange('deep-focus'),
    maxHighShare: 0.05,
    envelope: { maxPresenceShare: 0.03, maxSubToLowMid: 0.5, maxLowShare: 0.92 },
  },
  creative: {
    ...COMMON,
    loudnessLufs: loudnessRange('creative'),
    maxHighShare: 0.07,
    envelope: { maxPresenceShare: 0.05, maxSubToLowMid: 0.3, maxLowShare: 0.8 },
  },
  relax: {
    ...COMMON,
    loudnessLufs: loudnessRange('relax'),
    maxHighShare: 0.05,
    envelope: { maxPresenceShare: 0.03, maxSubToLowMid: 0.3, maxLowShare: 0.92 },
  },
  // Sleep is the darkest, and the quietest, by design.
  sleep: {
    ...COMMON,
    loudnessLufs: loudnessRange('sleep'),
    maxHighShare: 0.03,
    envelope: { maxPresenceShare: 0.015, maxSubToLowMid: 0.5, maxLowShare: 0.95 },
  },
};
