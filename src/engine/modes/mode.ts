/**
 * The fixed Mode vocabulary. Sound design (handoff 3) gives each Mode its own harmonic
 * vocabulary and variation ranges; for now the engine only records the selection.
 */
export const MODE_IDS = ['deep-focus', 'relax', 'sleep', 'adhd'] as const;

export type ModeId = (typeof MODE_IDS)[number];

/**
 * Modes that existed once and were removed (Creative, ADR 0023). Stored and imported data that
 * names one is dropped, not rejected, so an old profile still loads.
 */
export const RETIRED_MODE_IDS: readonly string[] = ['creative'];

export function isRetiredMode(value: unknown): boolean {
  return typeof value === 'string' && RETIRED_MODE_IDS.includes(value);
}

/**
 * Presets that moved to another Mode, by their old id (ADHD became its own Mode, ticket 04).
 * Stored and imported data that names one is moved with it.
 */
export const MOVED_PRESETS: Readonly<
  Record<string, { readonly mode: ModeId; readonly preset: string }>
> = {
  'deep-focus.adhd': { mode: 'adhd', preset: 'adhd.flagship' },
};

/** A record with a moved Preset, moved; anything else as it is. */
export function withMovedPreset<T>(record: T): T {
  if (typeof record !== 'object' || record === null) return record;
  const { preset } = record as { preset?: unknown };
  const moved = typeof preset === 'string' ? MOVED_PRESETS[preset] : undefined;
  return moved ? { ...record, mode: moved.mode, preset: moved.preset } : record;
}

export const DEFAULT_MODE: ModeId = 'deep-focus';

/** Runtime check for values arriving from storage or presets. */
export function isModeId(value: unknown): value is ModeId {
  return (MODE_IDS as readonly unknown[]).includes(value);
}
