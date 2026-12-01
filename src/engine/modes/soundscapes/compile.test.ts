/**
 * The soundscape tool's compiler (ADR 0024): each manifest layer to an AURA source, summed by
 * power, the loudest four kept, what can't play said; and every designed Soundscape in this
 * folder is exactly what its manifest in `soundscapes/` compiles to, so none drifts from its
 * design.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS } from '../catalogue.ts';
import { compileManifest, compileRecipe, matchLayer, presetIdOf, SCENE_LEVEL } from './compile.ts';
import type { DesignedSoundscape } from './designed-file.ts';

const AURA = {
  category: 'relax',
  title: 'Test',
  icon: 'rain',
  description: 'Rain and a stream.',
  gainDb: 1.5,
};

function manifest(layers: Record<string, unknown>[], aura: Record<string, unknown> = AURA) {
  return { id: 'test-scene', title: 'A test scene', layers, extensions: { aura } };
}
const layer = (id: string, gainDb: number, extra: Record<string, unknown> = {}) => ({
  id,
  name: id,
  gainDb,
  ...extra,
});
const procedural = (generator: string) => ({ source: { type: 'procedural', generator } });

describe('the soundscape compiler', () => {
  it('matches a layer by x-aura-source, then its generator, then its words', () => {
    expect(
      matchLayer(layer('a', 0, { 'x-aura-source': 'thunder', ...procedural('rain') })),
    ).toMatchObject({ source: 'thunder', by: 'x-aura-source' });
    expect(matchLayer(layer('b', 0, procedural('stream')))).toMatchObject({
      source: 'brook',
      by: 'generator',
    });
    expect(matchLayer(layer('Tawny owl, far off', 0))).toMatchObject({
      source: 'birds',
      by: 'words',
    });
    expect(matchLayer(layer('Waves on shingle', 0))).toMatchObject({ source: 'waves' });
    expect(matchLayer(layer('Distant traffic', 0))).toMatchObject({ source: null, by: 'no match' });
    expect(matchLayer(layer('Rain', 0, { 'x-aura-source': 'none' }))).toMatchObject({
      source: null,
      by: 'left out',
    });
  });

  it('sums layers on one source by power, relative to the loudest', () => {
    const { file } = compileManifest(
      manifest([
        layer('rain', 0, procedural('rain')),
        layer('robin', -10),
        layer('wren', -10),
        layer('off', 0, { 'x-aura-source': 'wind', enabled: false }),
      ]),
    );
    expect(file?.nature?.mix.rain).toBe(1);
    expect(file?.nature?.mix.birds).toBeCloseTo(Math.sqrt(2) * 10 ** -0.5, 3);
    expect(file?.nature?.mix.wind).toBeUndefined();
    expect(file?.nature?.level).toBe(SCENE_LEVEL);
    expect(file?.gainDb).toBe(1.5);
  });

  it('keeps the loudest four sources, says what it leaves out and why', () => {
    const { file, notes } = compileManifest(
      manifest([
        layer('rain', 0, procedural('rain')),
        layer('stream', -2, procedural('stream')),
        layer('wind', -4, procedural('wind')),
        layer('surf', -6, procedural('surf')),
        layer('crickets', -8, procedural('insect-chorus')),
        layer('fire', -40, { 'x-aura-source': 'bonfire' }),
        layer('traffic', -30),
      ]),
    );
    expect(Object.keys(file?.nature?.mix ?? {}).sort()).toEqual(['brook', 'rain', 'waves', 'wind']);
    expect(notes.join('\n')).toMatch(/not played: crickets \(only the loudest 4/);
    expect(notes.join('\n')).toMatch(/not played: traffic \(no AURA source/);
  });

  it('refuses a manifest without what AURA needs', () => {
    expect(compileManifest(manifest([layer('rain', 0, procedural('rain'))], {})).problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/^category/), expect.stringMatching(/^icon/)]),
    );
    expect(compileManifest({ ...manifest([]) }).problems).toContain(
      'nature.mix has no source above 0',
    );
    expect(compileManifest(manifest([], { ...AURA, title: 'x'.repeat(40) })).problems).toEqual(
      expect.arrayContaining([expect.stringMatching(/^title/)]),
    );
  });
});

const MANIFESTS = import.meta.glob<unknown>('/soundscapes/*.manifest.json', {
  eager: true,
  import: 'default',
});
const RECIPES = import.meta.glob<Record<string, unknown>>('/soundscapes/*/recipe.json', {
  eager: true,
  import: 'default',
});
const BESIDE = import.meta.glob<unknown>('/soundscapes/*/*.manifest.json', {
  eager: true,
  import: 'default',
});
const FILES = import.meta.glob<DesignedSoundscape & { $comment?: string }>('./*.aura.json', {
  eager: true,
  import: 'default',
});
const stem = (path: string) => path.replace(/^.*\//, '').replace(/\.(manifest|aura)\.json$/, '');
/** A recipe's id is its folder's name. */
const folder = (path: string) => path.split('/').at(-2) ?? '';
const committed = (id: string) => {
  const { $comment: _, ...file } = FILES[`./${id}.aura.json`] ?? {};
  void _;
  return file;
};

describe('the designed Soundscapes', () => {
  it('each compiled from its manifest or recipe as it stands, one for one', () => {
    const sources = [...Object.keys(MANIFESTS).map(stem), ...Object.keys(RECIPES).map(folder)];
    expect(Object.keys(FILES).map(stem).sort()).toEqual(sources.sort());
    for (const [path, design] of Object.entries(MANIFESTS)) {
      const compiled = compileManifest(design);
      expect(compiled.problems, path).toEqual([]);
      expect(compiled.file, `${path}: run npm run soundscape on it`).toEqual(committed(stem(path)));
    }
    for (const [path, recipe] of Object.entries(RECIPES)) {
      const nature =
        typeof recipe.nature === 'string'
          ? BESIDE[path.replace(/recipe\.json$/, recipe.nature)]
          : undefined;
      const compiled = compileRecipe(recipe, nature);
      expect(compiled.problems, path).toEqual([]);
      expect(recipe.id, `${path}: its id is its folder's name`).toBe(folder(path));
      expect(compiled.file, `${path}: run npm run soundscape on it`).toEqual(
        committed(folder(path)),
      );
    }
  });

  it('each offered as a Preset of its own, with what its file holds', () => {
    for (const file of Object.values(FILES)) {
      const preset = PRESETS.find((each) => each.id === presetIdOf(file));
      expect(preset?.name, file.id).toBe(file.title);
      expect(preset?.nature, file.id).toEqual(file.nature);
      expect(preset?.recorded ?? [], file.id).toEqual(file.recorded ?? []);
    }
  });
});
