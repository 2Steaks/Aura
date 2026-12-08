/**
 * The soundscape compiler (ADR 0024, ADR 0026, ADR 0030): a recipe in `soundscapes/<id>/` in,
 * the `DesignedSoundscape` the app builds its Preset from out. The app reads the recipes directly
 * (architecture review, candidate 6); `npm run soundscape` uses this to compile, render and level.
 *
 * No field is dropped silently: every key is known, and `iconBrief` — the studio's note for the
 * icon it draws — is the one allowed extra that the app does not play.
 */
import {
  designedProblems,
  SOUNDSCAPE_CATEGORIES,
  type DesignedSoundscape,
} from './designed-file.ts';

/** The recipe fields the app reads; `iconBrief` is for the studio's icon, not the app. */
const RECIPE_KEYS = new Set([
  'id',
  'category',
  'title',
  'icon',
  'iconBrief',
  'description',
  'gainDb',
  'bed',
  'pulse',
  'nature',
  'recorded',
  'piece',
  'controls',
]);

export interface Compiled {
  /** The file the app builds its Preset from, or null when there are problems. */
  readonly file: DesignedSoundscape | null;
  /** What stops it compiling. */
  readonly problems: readonly string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A recipe, compiled: its identity, bed, beat, recorded lanes and controls as written. */
export function compileRecipe(recipe: unknown): Compiled {
  if (!isRecord(recipe)) return { file: null, problems: ['the recipe is not an object'] };
  const problems: string[] = [];
  for (const key of Object.keys(recipe)) {
    if (!RECIPE_KEYS.has(key)) problems.push(`unknown recipe field "${key}"`);
  }
  if (recipe.nature !== undefined) {
    problems.push(
      'a recipe names a nature manifest: nature arrives as recorded pieces (ADR 0029, ADR 0030)',
    );
  }
  const pick = (key: string) => (recipe[key] === undefined ? {} : { [key]: recipe[key] });
  const file = {
    id: recipe.id,
    category: recipe.category,
    title: recipe.title,
    icon: recipe.icon,
    description: recipe.description,
    gainDb: recipe.gainDb ?? 0,
    ...pick('bed'),
    ...pick('pulse'),
    ...pick('recorded'),
    ...pick('piece'),
    ...pick('controls'),
  };
  problems.push(...designedProblems(file));
  if (problems.length > 0) return { file: null, problems };
  return { file: file as DesignedSoundscape, problems: [] };
}

/** The Preset id a compiled file plays as. */
export function presetIdOf(file: Pick<DesignedSoundscape, 'id' | 'category'>): string {
  return `${SOUNDSCAPE_CATEGORIES[file.category]}.${file.id}`;
}
