/**
 * The soundscape tool's compiler (ADR 0024): a Composition Manifest from the
 * nature-soundscape-designer skill in, the file AURA plays out. AURA plays nature with its own
 * synthesised sources, so each of the manifest's layers is matched to one of them: by the layer's
 * `x-aura-source` (a source id, or "none" to leave it out on purpose), else by its procedural
 * generator, else by the words that name it. Layers matching one source sum by power, so three
 * birds sit louder than one, and the strongest four sources are kept (the Nature budget).
 * What AURA can't play yet is said, never dropped quietly.
 *
 * The manifest's `extensions.aura` holds what only AURA needs: category, title (short), icon,
 * description, and gainDb (which the tool sets). Plain data in, plain data out: the tool runs this in Node.
 */
import { MAX_SCENE_SOURCES, NATURE_SOURCES, type NatureSourceId } from '../../nature/grid.ts';
import {
  designedProblems,
  SOUNDSCAPE_CATEGORIES,
  type DesignedSoundscape,
  type SoundscapeCategory,
} from './designed-file.ts';

/**
 * A scene plays at full level, and `gainDb` levels it with its Mode: the soundscape tool measures
 * it and writes back the gain that lands it on its Mode's loudness target.
 */
export const SCENE_LEVEL = 1;
/** Below this share of the loudest source, a source is too faint to be worth its voices. */
const MIN_WEIGHT = 0.05;

/** Procedural generators and the AURA source closest to each; null where none is. */
const GENERATORS: Readonly<Record<string, NatureSourceId | null>> = {
  wind: 'wind',
  'leaf-rustle': 'leaves',
  rain: 'rain',
  drips: 'rain',
  stream: 'brook',
  surf: 'waves',
  'insect-chorus': 'crickets',
  'insect-chirp': 'crickets',
  creak: null,
  custom: null,
};

/** Words that name a source, tried in order (thunder before rain, rain before water). */
const WORDS: readonly (readonly [NatureSourceId, RegExp])[] = [
  ['thunder', /\b(thunder|storm|rumble)/],
  ['bonfire', /\b(fire|bonfire|crackl|ember|hearth|campfire)/],
  ['rain', /\b(rain|drizzle|shower|drip|drop)/],
  ['waves', /\b(wave|surf|sea|ocean|shore|tide|backwash|shingle|swash|beach)/],
  ['brook', /\b(brook|stream|creek|river|trickle|burn|beck|water|waterfall|rill)/],
  ['crickets', /\b(cricket|insect|katydid|cicada|grasshopper|crickets|chirr)/],
  ['leaves', /\b(lea(f|ves)|rustl|foliage|canopy|reed|grass)/],
  ['wind', /\b(wind|breeze|gust|air|draught)/],
  [
    'birds',
    /\b(bird|owl|robin|blackbird|thrush|wren|finch|pigeon|dove|gull|warbler|nightjar|cuckoo|lark|tit|crow|rook|songbird|dawn chorus|chiffchaff|blackcap|nightingale|oystercatcher|curlew|heron|duck|goose)/,
  ],
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isSource = (value: unknown): value is NatureSourceId =>
  typeof value === 'string' && (NATURE_SOURCES as readonly string[]).includes(value);

/** How one manifest layer was heard (or not). */
export interface LayerMatch {
  readonly layer: string;
  readonly source: NatureSourceId | null;
  /** How it was matched: `x-aura-source`, its generator, its words, or why it wasn't. */
  readonly by: 'x-aura-source' | 'generator' | 'words' | 'left out' | 'no match';
}

export interface Compiled {
  /** The file to write, or null when there are problems. */
  readonly file: (DesignedSoundscape & { readonly layers?: readonly LayerMatch[] }) | null;
  /** What stops it compiling. */
  readonly problems: readonly string[];
  /** What the designer should know: layers not played, sources over the budget, defaults used. */
  readonly notes: readonly string[];
}

function matchSource(source: unknown): Pick<LayerMatch, 'source' | 'by'> | null {
  if (!isRecord(source)) return null;
  if (source.type === 'procedural' && typeof source.generator === 'string') {
    const match = GENERATORS[source.generator];
    return match ? { source: match, by: 'generator' } : null;
  }
  if (source.type === 'hybrid' && Array.isArray(source.layers)) {
    for (const each of source.layers) {
      const match = matchSource(each);
      if (match) return match;
    }
  }
  return null;
}

/** The AURA source a manifest layer plays as. */
export function matchLayer(layer: Record<string, unknown>): LayerMatch {
  const id = String(layer.id ?? '?');
  const chosen = layer['x-aura-source'];
  if (chosen === 'none') return { layer: id, source: null, by: 'left out' };
  if (isSource(chosen)) return { layer: id, source: chosen, by: 'x-aura-source' };
  const generated = matchSource(layer.source);
  if (generated) return { layer: id, ...generated };
  const words = [layer.name, layer.description, layer.species, layer.id]
    .filter((each) => typeof each === 'string')
    .join(' ')
    .toLowerCase();
  const found = WORDS.find(([, pattern]) => pattern.test(words));
  return found
    ? { layer: id, source: found[0], by: 'words' }
    : { layer: id, source: null, by: 'no match' };
}

const CATEGORY_BY_USE: Readonly<Record<string, SoundscapeCategory>> = {
  sleep: 'sleep',
  focus: 'focus',
  meditation: 'relax',
  immersion: 'relax',
};

const round = (value: number, places = 3) => Number(value.toFixed(places));

/** A manifest's layers as a Nature mix: each matched to a source, summed by power, the loudest four kept. */
export function natureSceneOf(manifest: Record<string, unknown>): {
  readonly mix: Partial<Record<NatureSourceId, number>>;
  readonly matches: readonly LayerMatch[];
  readonly notes: readonly string[];
} {
  const notes: string[] = [];
  // Each layer to a source, summed by power per source.
  const layers = Array.isArray(manifest.layers) ? manifest.layers.filter(isRecord) : [];
  const matches: LayerMatch[] = [];
  const power = new Map<NatureSourceId, number>();
  for (const layer of layers) {
    if (layer.enabled === false) continue;
    const match = matchLayer(layer);
    matches.push(match);
    if (!match.source) {
      if (match.by === 'no match') {
        notes.push(`not played: ${match.layer} (no AURA source sounds like it; set x-aura-source)`);
      }
      continue;
    }
    const gainDb =
      typeof layer.gainDb === 'number' && Number.isFinite(layer.gainDb) ? layer.gainDb : 0;
    power.set(match.source, (power.get(match.source) ?? 0) + 10 ** (gainDb / 10));
  }

  const ranked = [...power.entries()]
    .map(([source, sum]) => [source, Math.sqrt(sum)] as const)
    .sort(([, a], [, b]) => b - a);
  const loudest = ranked[0]?.[1] ?? 0;
  const mix: Partial<Record<NatureSourceId, number>> = {};
  ranked.forEach(([source, amplitude], index) => {
    const weight = loudest > 0 ? amplitude / loudest : 0;
    if (index >= MAX_SCENE_SOURCES) {
      notes.push(`not played: ${source} (only the loudest ${MAX_SCENE_SOURCES} sources play)`);
    } else if (weight < MIN_WEIGHT) {
      notes.push(`not played: ${source} (more than 26 dB under the loudest)`);
    } else {
      mix[source] = round(weight);
    }
  });

  return { mix, matches, notes };
}

/** A manifest, compiled. */
export function compileManifest(manifest: unknown): Compiled {
  if (!isRecord(manifest))
    return { file: null, problems: ['the manifest is not an object'], notes: [] };
  const notes: string[] = [];
  const problems: string[] = [];
  const extensions = isRecord(manifest.extensions) ? manifest.extensions : {};
  const aura = isRecord(extensions.aura) ? extensions.aura : {};
  if (!isRecord(extensions.aura)) {
    problems.push('extensions.aura is missing (category, title, icon, description)');
  }

  const mood = isRecord(manifest.mood) ? manifest.mood : {};
  let category = aura.category;
  if (category === undefined && typeof mood.useCase === 'string') {
    category = CATEGORY_BY_USE[mood.useCase];
    if (category) notes.push(`category taken from mood.useCase: ${String(category)}`);
  }
  const title = aura.title ?? manifest.title;

  const scene = natureSceneOf(manifest);
  notes.push(...scene.notes);

  const file = {
    id: manifest.id,
    category,
    title,
    icon: aura.icon,
    description: aura.description,
    nature: { mix: scene.mix, level: SCENE_LEVEL },
    gainDb: aura.gainDb ?? 0,
    layers: scene.matches,
  };
  problems.push(...designedProblems(file));
  if (problems.length > 0) return { file: null, problems, notes };
  return { file: file as DesignedSoundscape & { layers?: LayerMatch[] }, problems, notes };
}

/** The Preset id a compiled file plays as. */
export function presetIdOf(file: Pick<DesignedSoundscape, 'id' | 'category'>): string {
  return `${SOUNDSCAPE_CATEGORIES[file.category]}.${file.id}`;
}

/**
 * A recipe (ADR 0026), compiled: its identity, bed, beat, recorded lanes and controls as written,
 * and its Nature scene from the nature-soundscape-designer manifest beside it, if it names one.
 */
export function compileRecipe(recipe: unknown, natureManifest?: unknown): Compiled {
  if (!isRecord(recipe))
    return { file: null, problems: ['the recipe is not an object'], notes: [] };
  const notes: string[] = [];
  const problems: string[] = [];
  let nature: { mix: Partial<Record<NatureSourceId, number>>; level: number } | undefined;
  let matches: readonly LayerMatch[] = [];
  if (recipe.nature !== undefined) {
    if (!isRecord(natureManifest))
      problems.push(`the nature manifest ${String(recipe.nature)} is missing`);
    else {
      const scene = natureSceneOf(natureManifest);
      notes.push(...scene.notes);
      matches = scene.matches;
      if (Object.keys(scene.mix).length > 0) nature = { mix: scene.mix, level: SCENE_LEVEL };
      else notes.push('the nature manifest has nothing AURA plays: no Nature scene');
    }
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
    ...(nature ? { nature } : {}),
    ...pick('recorded'),
    ...pick('piece'),
    ...pick('controls'),
    ...(matches.length > 0 ? { layers: matches } : {}),
  };
  problems.push(...designedProblems(file));
  if (problems.length > 0) return { file: null, problems, notes };
  return { file: file as DesignedSoundscape & { layers?: LayerMatch[] }, problems, notes };
}
