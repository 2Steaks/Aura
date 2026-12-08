/**
 * The soundscape compiler (ADR 0024, ADR 0026, ADR 0030): a recipe is the app's source, compiled
 * in memory; every field survives (except `iconBrief`, the studio's note), and every recipe is
 * offered as a Preset of its own.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../catalogue.ts';
import { compileRecipe, presetIdOf } from './compile.ts';

const RECIPES = import.meta.glob<Record<string, unknown>>('/soundscapes/*/recipe.json', {
  eager: true,
  import: 'default',
});

/** A recipe's id is its folder's name. */
const folder = (path: string) => path.split('/').at(-2) ?? '';

describe('the designed Soundscapes', () => {
  it('each compiles with no field lost, and its id is its folder', () => {
    for (const [path, recipe] of Object.entries(RECIPES)) {
      const compiled = compileRecipe(recipe);
      expect(compiled.problems, path).toEqual([]);
      expect(recipe.id, `${path}: its id is its folder's name`).toBe(folder(path));
      const { iconBrief: _iconBrief, ...expected } = recipe as {
        readonly iconBrief?: string;
        readonly [key: string]: unknown;
      };
      void _iconBrief;
      expect(compiled.file, `${path}: it should compile as written`).toEqual({
        ...expected,
        gainDb: recipe.gainDb ?? 0,
      });
    }
  });

  it('each offered as a Preset of its own, with what its recipe holds', () => {
    for (const recipe of Object.values(RECIPES)) {
      const file = compileRecipe(recipe).file;
      expect(file, String(recipe.id)).not.toBeNull();
      if (!file) continue;
      const preset = PRESETS.find((each) => each.id === presetIdOf(file));
      expect(preset?.name, String(recipe.id)).toBe(recipe.title);
      expect(preset?.recorded ?? [], String(recipe.id)).toEqual(recipe.recorded ?? []);
    }
  });

  it('refuses a field the app does not know, and a nature manifest', () => {
    const IDENTITY = {
      id: 'test',
      category: 'relax',
      title: 'Test',
      icon: 'rain',
      description: 'Rain.',
    };
    expect(compileRecipe({ ...IDENTITY, mystery: true }).problems).toContain(
      'unknown recipe field "mystery"',
    );
    expect(compileRecipe({ ...IDENTITY, nature: 'nature.manifest.json' }).problems).toContain(
      'a recipe names a nature manifest: nature arrives as recorded pieces (ADR 0029, ADR 0030)',
    );
  });
});
