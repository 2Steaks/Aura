/**
 * The fixed Mode vocabulary. Sound design (handoff 3) gives each Mode its own harmonic
 * vocabulary and variation ranges; for now the engine only records the selection.
 */
export const MODE_IDS = ['deep-focus', 'creative', 'relax', 'sleep'] as const;

export type ModeId = (typeof MODE_IDS)[number];

export const DEFAULT_MODE: ModeId = 'deep-focus';

/** Runtime check for values arriving from storage or presets. */
export function isModeId(value: unknown): value is ModeId {
  return (MODE_IDS as readonly unknown[]).includes(value);
}
