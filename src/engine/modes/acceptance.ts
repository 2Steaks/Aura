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
import { natureRecordings, type NatureRecordings } from '../nature/recordings.ts';
import { loudnessRange } from './loudness.ts';
import type { ModePreset } from './mode-definition.ts';
import type { ModeId } from './mode.ts';
import { kindOf } from './soundscape-kind.ts';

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
  relax: {
    ...COMMON,
    loudnessLufs: loudnessRange('relax'),
    maxHighShare: 0.05,
    envelope: { maxPresenceShare: 0.03, maxSubToLowMid: 0.3, maxLowShare: 0.92 },
  },
  // ADHD shares Deep Focus's key and room, so its envelope.
  adhd: {
    ...COMMON,
    loudnessLufs: loudnessRange('adhd'),
    maxHighShare: 0.05,
    envelope: { maxPresenceShare: 0.03, maxSubToLowMid: 0.5, maxLowShare: 0.92 },
  },
  // Sleep is the darkest, and the quietest, by design.
  sleep: {
    ...COMMON,
    loudnessLufs: loudnessRange('sleep'),
    maxHighShare: 0.03,
    envelope: { maxPresenceShare: 0.015, maxSubToLowMid: 0.5, maxLowShare: 0.95 },
  },
};

/**
 * A designed nature Soundscape's profile (ADR 0024): its Mode's loudness and every safety bound,
 * but nature's own spectrum. Rain, surf and water are broadband by nature, so the music's
 * presence ceiling would reject the sound itself; this one still catches a harsh or hissing
 * mix. High is the Nature sources' own ceiling (nature.test.ts); presence was first set from
 * Rain on Leaves (20%), pending the listening pass.
 */
const NATURE: Omit<AcceptanceProfile, 'loudnessLufs'> = {
  ...COMMON,
  maxHighShare: 0.15,
  envelope: { maxPresenceShare: 0.25, maxSubToLowMid: 0.5, maxLowShare: 0.92 },
};

/**
 * Nature played from recordings (ADR 0029, the owner's call 2026-12-07): real rain, fire, surf and
 * thunder peak 18–40 dB over their own loudness (a big drop by the mic), so at the defaults they
 * may peak up to AURA's ceiling, as commercial nature audio is mastered, and not 4 dB under it.
 * Everything else holds: loudness, spectrum, and the limiter idle at the defaults.
 */
const RECORDED_NATURE: Omit<AcceptanceProfile, 'loudnessLufs'> = {
  ...NATURE,
  defaultTruePeakDbfs: COMMON.maxTruePeakDbfs,
};

/**
 * Whether a nature scene can sound a recorded source: any, where the listener's marker moves the
 * scene (a Preset showing the Nature control), else one its own mix plays.
 */
export function playsRecordedNature(
  preset: Pick<ModePreset, 'nature' | 'controls'>,
  recorded: NatureRecordings = natureRecordings(),
): boolean {
  if (!preset.nature) return false;
  const ids = Object.keys(recorded);
  if (preset.controls?.includes('nature')) return ids.length > 0;
  return ids.some((id) => (preset.nature?.mix[id as keyof typeof recorded] ?? 0) > 0);
}

/**
 * The profile a Preset is held to: its Mode's, or nature's for a designed nature Soundscape. A
 * aura-studio piece under the Mode's music (ADR 0027) keeps the Mode's profile but nature's
 * high and presence ceilings: its recordings are as broadband as nature's.
 */
export function acceptanceFor(
  preset: Pick<
    ModePreset,
    'mode' | 'kind' | 'scenes' | 'nature' | 'recorded' | 'noiseBed' | 'piece' | 'controls'
  >,
  recorded: NatureRecordings = natureRecordings(),
): AcceptanceProfile {
  const kind = kindOf(preset);
  if (kind === 'nature') {
    const profile = playsRecordedNature(preset, recorded) ? RECORDED_NATURE : NATURE;
    return { ...profile, loudnessLufs: loudnessRange(preset.mode) };
  }
  // Recordings alone and a piece's own music are broadband by nature; the Mode's music profile
  // would reject the sound itself.
  if (kind === 'piece' || kind === 'recordings') {
    return { ...NATURE, loudnessLufs: loudnessRange(preset.mode) };
  }
  const own = ACCEPTANCE[preset.mode];
  if (!preset.piece) return own;
  return {
    ...own,
    maxHighShare: NATURE.maxHighShare,
    envelope: { ...own.envelope, maxPresenceShare: NATURE.envelope.maxPresenceShare },
  };
}
