/**
 * Deep-merge a Scene's partial Soundscape onto a Preset's Soundscape. Objects merge key by
 * key; arrays replace wholesale (a scene that redefines chord shapes or roots means exactly
 * that list); an absent override leaves the base value.
 */
import type { SoundscapeInput } from './soundscape.ts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeValue(base: unknown, override: unknown): unknown {
  if (override === undefined) return base;
  if (Array.isArray(base) || Array.isArray(override)) return override;
  if (isRecord(base) && isRecord(override)) {
    const result: Record<string, unknown> = { ...base };
    for (const [key, value] of Object.entries(override)) {
      result[key] = mergeValue(base[key], value);
    }
    return result;
  }
  return override;
}

/** Merge a partial override onto a base Soundscape, returning a new input (not validated). */
export function mergeSoundscape(
  base: SoundscapeInput,
  overrides: SoundscapeInput,
): SoundscapeInput {
  return mergeValue(base, overrides) as SoundscapeInput;
}
