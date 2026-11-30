/**
 * A designed Soundscape's file (ADR 0024), as the soundscape tool writes it and the app reads
 * it, and the checks both make on it. Plain data and functions only: the tool runs this in Node.
 */
import { NATURE_SOURCES, type NatureScene, type NatureSourceId } from '../../nature/grid.ts';
import type { ModeId } from '../mode.ts';

/** The listener's categories and the Mode each plays in (ADHD has its own Mode from ticket 04). */
export const SOUNDSCAPE_CATEGORIES = {
  focus: 'deep-focus',
  adhd: 'deep-focus',
  relax: 'relax',
  sleep: 'sleep',
} as const satisfies Record<string, ModeId>;
export type SoundscapeCategory = keyof typeof SOUNDSCAPE_CATEGORIES;

/** A compiled Soundscape file, as the soundscape tool writes it. */
export interface DesignedSoundscape {
  readonly id: string;
  readonly category: SoundscapeCategory;
  readonly title: string;
  readonly icon: string;
  /** How it sounds, never what it does for the listener (`CLAIM_WORDS`). */
  readonly description: string;
  readonly nature: NatureScene;
  /** The master trim that levels it with its Mode (`output.gainDb`, ±6 dB). */
  readonly gainDb: number;
}

export const MAX_TITLE_LENGTH = 32;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_GAIN_DB = 6;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCategory = (value: unknown): value is SoundscapeCategory =>
  typeof value === 'string' && Object.hasOwn(SOUNDSCAPE_CATEGORIES, value);
const isSource = (value: string): value is NatureSourceId =>
  (NATURE_SOURCES as readonly string[]).includes(value);
const text = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;

/** Every problem with a compiled file, in words for whoever designed it; none: it is sound. */
export function designedProblems(value: unknown): string[] {
  if (!isRecord(value)) return ['is not an object'];
  const problems: string[] = [];
  if (typeof value.id !== 'string' || !SLUG.test(value.id)) problems.push('id is not a slug');
  if (!isCategory(value.category)) {
    problems.push(`category is not one of ${Object.keys(SOUNDSCAPE_CATEGORIES).join(', ')}`);
  }
  if (!text(value.title, MAX_TITLE_LENGTH)) {
    problems.push(`title is empty or longer than ${MAX_TITLE_LENGTH}`);
  }
  if (typeof value.icon !== 'string' || value.icon.length === 0) problems.push('icon is missing');
  if (!text(value.description, 240)) problems.push('description is empty or too long');
  const gain = value.gainDb;
  if (typeof gain !== 'number' || !Number.isFinite(gain) || Math.abs(gain) > MAX_GAIN_DB) {
    problems.push(`gainDb is not within ±${MAX_GAIN_DB}`);
  }
  const nature = value.nature;
  if (!isRecord(nature) || !isRecord(nature.mix)) return [...problems, 'nature.mix is missing'];
  const level = nature.level;
  if (typeof level !== 'number' || !(level > 0 && level <= 1)) {
    problems.push('nature.level is not above 0 and at most 1');
  }
  let heard = 0;
  for (const [source, weight] of Object.entries(nature.mix)) {
    if (!isSource(source)) problems.push(`nature.mix has an unknown source "${source}"`);
    else if (typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 1) {
      problems.push(`nature.mix.${source} is not 0–1`);
    } else if (weight > 0) heard++;
  }
  if (heard === 0) problems.push('nature.mix has no source above 0');
  return problems;
}
