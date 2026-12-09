/**
 * Designed Soundscapes (ADR 0024, ADR 0026): one recipe each in `soundscapes/<id>/recipe.json`,
 * found by the build and offered as a Preset with its own title, icon and words. There is no list
 * to edit and no compiled copy to drift: the recipe is the source, compiled in memory here.
 *
 * A recipe may hold any of: a generative bed (silent, or the category's flagship with its Layers
 * and texture changed), a beat (the Pulse: Style, tempo, kit, level), a recorded lane and a piece.
 * Without a flagship bed it has no Scenes (the Mode's would bring the music back) and is held to
 * nature's acceptance profile; with one it keeps the flagship's Scenes and the Mode's.
 */
import { isLayerId, LAYER_IDS, type LayerId } from '../../layers/registry.ts';
import { PULSE_STYLES, pulseTempoRange, type PulseStyle } from '../../layers/pulse.ts';
import { BEAT_KITS, type BeatKit } from '../../pulse/beat-bank.ts';
import { RECORDED_SETS, type RecordedLane, type RecordedSet } from '../../recorded/recorded-bus.ts';
import { PIECES, WITHHELD_PIECES } from '../../manifest/pieces.ts';
import {
  SOUNDSCAPE_CONTROLS,
  type ModePreset,
  type SoundscapeControl,
  type SoundscapeKind,
} from '../mode-definition.ts';
import { SOUNDSCAPE_CATEGORIES, type DesignedSoundscape } from './designed-file.ts';
import { compileRecipe } from './compile.ts';

const isStyle = (value: string): value is PulseStyle =>
  (PULSE_STYLES as readonly string[]).includes(value);
const isKit = (value: string): value is BeatKit => (BEAT_KITS as readonly string[]).includes(value);
const isControl = (value: string): value is SoundscapeControl =>
  (SOUNDSCAPE_CONTROLS as readonly string[]).includes(value);

/**
 * What the engine refuses in a file that passed `designedProblems`: names it doesn't know. `sets`
 * is the shipped recorded sets (tests pass their own).
 */
export function engineProblems(
  file: DesignedSoundscape,
  sets: Readonly<Record<string, Pick<RecordedSet, 'kind'>>> = RECORDED_SETS,
): string[] {
  const problems: string[] = [];
  for (const layer of Object.keys(file.bed?.levels ?? {})) {
    if (!isLayerId(layer)) problems.push(`bed.levels has an unknown Layer "${layer}"`);
  }
  if (file.pulse) {
    const { style, tempoBpm, kit } = file.pulse;
    if (!isStyle(style)) problems.push(`pulse.style is not one of ${PULSE_STYLES.join(', ')}`);
    else {
      const range = pulseTempoRange(style);
      if (tempoBpm < range.min || tempoBpm > range.max) {
        problems.push(`pulse.tempoBpm for ${style} is ${range.min}–${range.max}`);
      }
    }
    if (kit !== undefined && !isKit(kit))
      problems.push(`pulse.kit is not one of ${BEAT_KITS.join(', ')}`);
  }
  for (const lane of file.recorded ?? []) {
    const set = sets[lane.set];
    if (!set) problems.push(`recorded set "${lane.set}" is not in recorded-sets.json`);
    else if (lane.mode === 'events' && set.kind !== 'one-shots') {
      problems.push(
        `recorded set "${lane.set}" holds ${set.kind}, not one-shots for an events lane`,
      );
    } else if (lane.mode === 'sequence' && set.kind === 'one-shots') {
      problems.push(`recorded set "${lane.set}" holds one-shots, not material to sequence`);
    }
  }
  for (const control of file.controls ?? []) {
    if (!isControl(control)) problems.push(`controls has an unknown control "${control}"`);
  }
  if (file.piece && !PIECES.has(file.piece.id)) {
    problems.push(`piece "${file.piece.id}" is not imported (npm run import-piece)`);
  }
  return problems;
}

/** The controls a recipe shows when it doesn't say: the macros with a music bed, the beat with one. */
function derivedControls(file: DesignedSoundscape): SoundscapeControl[] {
  const controls: SoundscapeControl[] = [];
  if (file.bed?.from === 'flagship') controls.push('intensity', 'texture', 'movement');
  if (file.pulse) controls.push('beat');
  return controls;
}

/**
 * The Preset a compiled file plays as, built on its Mode's flagship so its data is whole. It
 * keeps the flagship's spectral shaping: the Nature sources are calibrated through it (ADR 0021).
 */
export function designedPreset(file: DesignedSoundscape, flagship: ModePreset): ModePreset {
  const mode = SOUNDSCAPE_CATEGORIES[file.category];
  const id = `${mode}.${file.id}`;
  const base = flagship.soundscape;
  const music = file.bed?.from === 'flagship';
  const silent = Object.fromEntries(LAYER_IDS.map((layer) => [layer, 0])) as Record<
    LayerId,
    number
  >;
  const levels: Partial<Record<LayerId, number>> = {
    ...(music ? base.layers?.levels : silent),
    ...Object.fromEntries(
      Object.entries(file.bed?.levels ?? {}).filter(([layer]) => isLayerId(layer)),
    ),
  };
  const parameters = { ...base.layers?.parameters };
  if (file.pulse && isStyle(file.pulse.style)) {
    const range = pulseTempoRange(file.pulse.style);
    levels.pulse = file.pulse.level;
    parameters['pulse.style'] = PULSE_STYLES.indexOf(file.pulse.style);
    parameters['pulse.tempo'] = Math.min(
      1,
      Math.max(0, (file.pulse.tempoBpm - range.min) / (range.max - range.min)),
    );
    if (file.pulse.kit && isKit(file.pulse.kit))
      parameters['pulse.kit'] = BEAT_KITS.indexOf(file.pulse.kit);
  }
  const texture = file.bed?.texture;
  const recorded = (file.recorded ?? []) as readonly RecordedLane[];
  const imported = file.piece ? PIECES.get(file.piece.id) : undefined;
  const piece = imported
    ? {
        ...imported,
        gainDb: file.piece?.gainDb ?? 0,
        ...(file.piece?.labels ? { labels: file.piece.labels } : {}),
      }
    : undefined;
  const kind: SoundscapeKind = file.nature
    ? 'nature'
    : music
      ? 'music'
      : piece
        ? 'piece'
        : 'recordings';
  return {
    id,
    mode,
    name: file.title,
    description: file.description,
    icon: file.icon,
    kind,
    controls: file.controls ? file.controls.filter(isControl) : derivedControls(file),
    ...(file.nature ? { nature: file.nature } : {}),
    ...(recorded.length > 0 ? { recorded } : {}),
    ...(piece ? { piece } : {}),
    // Without the flagship's music, no Scenes (the Mode's would bring the Layers back); the
    // kind settles its nature acceptance profile.
    ...(music ? {} : { scenes: [] }),
    soundscape: {
      ...base,
      id,
      ...(texture
        ? {
            texture: {
              ...base.texture,
              ...(texture.events ? { events: { ...base.texture?.events, ...texture.events } } : {}),
              ...(texture.eventsPerMinute ? { eventsPerMinute: texture.eventsPerMinute } : {}),
            },
          }
        : {}),
      layers: { ...base.layers, levels, parameters },
      output: { gainDb: file.gainDb },
    },
  };
}

const RECIPES = import.meta.glob<unknown>('/soundscapes/*/recipe.json', {
  eager: true,
  import: 'default',
});

/**
 * Every recipe here as a Preset, in file order. A recipe with problems fails loudly (it never
 * ships quietly broken: the catalogue tests load this at once). One that plays a draft piece
 * this build withholds (a production build: drafts are development only) is left out.
 */
export function designedPresets(
  flagships: readonly ModePreset[],
  recipes: Readonly<Record<string, unknown>> = RECIPES,
  withheld: ReadonlySet<string> = WITHHELD_PIECES,
): ModePreset[] {
  return Object.keys(recipes)
    .sort()
    .filter((path) => {
      const piece = (recipes[path] as { piece?: { id?: unknown } } | null)?.piece?.id;
      return !(typeof piece === 'string' && withheld.has(piece));
    })
    .map((path) => {
      const compiled = compileRecipe(recipes[path]);
      if (compiled.problems.length > 0) throw new Error(`${path}: ${compiled.problems.join('; ')}`);
      const file = compiled.file;
      if (!file) throw new Error(`${path}: did not compile`);
      const refused = engineProblems(file);
      if (refused.length > 0) throw new Error(`${path}: ${refused.join('; ')}`);
      const mode = SOUNDSCAPE_CATEGORIES[file.category];
      const flagship = flagships.find((each) => each.mode === mode);
      if (!flagship) throw new Error(`${path}: no flagship for ${mode}`);
      return designedPreset(file, flagship);
    });
}
