/**
 * Designed Soundscapes (ADR 0024): one `*.aura.json` file each in this folder, compiled by the
 * soundscape tool (`npm run soundscape`) from a Composition Manifest in `soundscapes/`. A file
 * here is found by the build and offered as a Preset with its own title, icon and words; there
 * is no list to edit. Edit the manifest and compile again, never the file.
 *
 * A designed Soundscape is nature alone: a fixed mix of the Nature sources at its own level,
 * every Layer silent, no Scenes (so nothing brings the music back) and no controls of its own.
 */
import { LAYER_IDS, type LayerId } from '../../layers/registry.ts';
import type { ModePreset } from '../mode-definition.ts';
import {
  designedProblems,
  SOUNDSCAPE_CATEGORIES,
  type DesignedSoundscape,
} from './designed-file.ts';

/**
 * The Preset a compiled file plays as, built on its Mode's flagship so its data is whole. It
 * keeps the flagship's spectral shaping: the Nature sources are calibrated through it (ADR 0021).
 */
export function designedPreset(file: DesignedSoundscape, flagship: ModePreset): ModePreset {
  const mode = SOUNDSCAPE_CATEGORIES[file.category];
  const id = `${mode}.${file.id}`;
  const base = flagship.soundscape;
  const silent = Object.fromEntries(LAYER_IDS.map((layer) => [layer, 0])) as Record<
    LayerId,
    number
  >;
  return {
    id,
    mode,
    name: file.title,
    description: file.description,
    icon: file.icon,
    controls: [],
    nature: file.nature,
    // No Scenes: the Mode's would bring the Layers back.
    scenes: [],
    soundscape: {
      ...base,
      id,
      layers: { ...base.layers, levels: silent },
      output: { gainDb: file.gainDb },
    },
  };
}

const FILES = import.meta.glob<unknown>('./*.aura.json', { eager: true, import: 'default' });

/**
 * Every designed Soundscape here as a Preset, in file order. A file with problems fails loudly
 * (it never ships quietly broken: the catalogue tests load this at once).
 */
export function designedPresets(flagships: readonly ModePreset[]): ModePreset[] {
  return Object.keys(FILES)
    .sort()
    .map((path) => {
      const value = FILES[path];
      const problems = designedProblems(value);
      if (problems.length > 0) throw new Error(`${path}: ${problems.join('; ')}`);
      const file = value as DesignedSoundscape;
      const mode = SOUNDSCAPE_CATEGORIES[file.category];
      const flagship = flagships.find((each) => each.mode === mode);
      if (!flagship) throw new Error(`${path}: no flagship for ${mode}`);
      return designedPreset(file, flagship);
    });
}
