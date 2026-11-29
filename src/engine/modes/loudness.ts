/**
 * The loudness design (refinement, handoff 8, ticket 03): one target every Mode is levelled to,
 * so switching never needs the volume touched, and Sleep deliberately a little quieter. The
 * Presets meet it through `output.gainDb`; tests hold them to it.
 *
 * Provisional until the listening log approves it: Sleep's −2 LU comes from the brief ("Sleep
 * sits a little quieter") and sound design's open question, not yet from a listening session.
 */
import type { ModeId } from './mode.ts';

/** Integrated loudness every waking Mode is levelled to, LUFS. */
export const LOUDNESS_TARGET_LUFS = -20;
/** How far a Mode may land from its target, at its defaults, across Seeds (LU). */
export const LOUDNESS_TOLERANCE_LU = 1.5;
/** Each Mode's offset from the common target (LU): Sleep sits lower. */
export const MODE_LOUDNESS_OFFSET_LU: Readonly<Record<ModeId, number>> = {
  'deep-focus': 0,
  creative: 0,
  relax: 0,
  sleep: -2,
};

/** The loudness range a Mode must land in at its defaults, LUFS. */
export function loudnessRange(mode: ModeId): { readonly min: number; readonly max: number } {
  const target = LOUDNESS_TARGET_LUFS + MODE_LOUDNESS_OFFSET_LU[mode];
  return { min: target - LOUDNESS_TOLERANCE_LU, max: target + LOUDNESS_TOLERANCE_LU };
}
