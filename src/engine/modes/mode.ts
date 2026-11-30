/**
 * The fixed Mode vocabulary. Sound design (handoff 3) gives each Mode its own harmonic
 * vocabulary and variation ranges; for now the engine only records the selection.
 */
export const MODE_IDS = ['deep-focus', 'relax', 'sleep'] as const;

export type ModeId = (typeof MODE_IDS)[number];

/**
 * Modes that existed once and were removed (Creative, ADR 0023). Stored and imported data that
 * names one is dropped, not rejected, so an old profile still loads.
 */
export const RETIRED_MODE_IDS: readonly string[] = ['creative'];

export function isRetiredMode(value: unknown): boolean {
  return typeof value === 'string' && RETIRED_MODE_IDS.includes(value);
}

export const DEFAULT_MODE: ModeId = 'deep-focus';

/** Runtime check for values arriving from storage or presets. */
export function isModeId(value: unknown): value is ModeId {
  return (MODE_IDS as readonly unknown[]).includes(value);
}
