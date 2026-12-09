/**
 * The Soundscape catalogue (architecture review, candidate 1): one index over the Presets the
 * engine was given and the ones the listener is offered. The UI asks this module instead of
 * searching `PRESETS` itself, so the engine, the view, settings and tests agree on one list.
 *
 * It hides the small facts every consumer used to re-derive: which Presets a category offers,
 * which is its flagship, what a Preset is called, which controls it shows and whether it is
 * offered at all.
 */
import {
  FLAGSHIP_PRESETS,
  PRESETS,
  type EngineSnapshot,
  type ModeId,
  type ModePreset,
  type SoundscapeControl,
} from '../engine/index.ts';
import { MODE_COPY, soundscapeName } from './copy.ts';
import { controlsOf } from './listening/controls.ts';

/** What a snapshot names: its Mode, and the Soundscape (the Scene while playing). */
export interface NowPlaying {
  readonly mode: ModeId;
  readonly modeName: string;
  /**
   * The Soundscape: the Scene the conductor holds while playing, else the Preset's own name
   * where it says more than the Mode's, else the Mode's tagline.
   */
  readonly soundscape: string;
}

/** What the view shows for one category: its Mode, its chosen Soundscape and its controls. */
export interface PresentedSoundscape extends NowPlaying {
  /** The chosen Preset, if it is still offered in this category; null where none is chosen. */
  readonly preset: ModePreset | null;
  /** The controls the chosen Soundscape shows. */
  readonly controls: readonly SoundscapeControl[];
  /** Its Colour control, if it declares one. */
  readonly colour: NonNullable<ModePreset['colour']> | null;
}

export interface SoundscapeCatalogue {
  /** Every Preset the engine may load, in catalogue order. */
  readonly presets: readonly ModePreset[];
  /** The Presets the listener may choose from, in catalogue order. */
  readonly offered: readonly ModePreset[];
  /** A Preset by id, or null. */
  byId(id: string | null | undefined): ModePreset | null;
  /** Every Preset of a Mode, flagship first as the catalogue orders them. */
  inCategory(mode: ModeId): readonly ModePreset[];
  /** The Presets of a Mode the listener is offered. */
  offeredInCategory(mode: ModeId): readonly ModePreset[];
  /** The Mode's default Preset: the first one the engine would select. */
  flagship(mode: ModeId): ModePreset | null;
  /**
   * The Soundscape now playing, or the chosen one before anything starts, or the Mode's
   * flagship: the one record the view and the remembered controls resolve.
   */
  playing(engine: EngineSnapshot | null, mode: ModeId, chosen?: string | null): ModePreset | null;
  /**
   * The Preset chosen in a category, if it is still offered there; null when none is chosen,
   * the id names another Mode, or the Preset is no longer offered.
   */
  chosen(mode: ModeId, id: string | null | undefined): ModePreset | null;
  /** What a snapshot names: its Mode and the Soundscape, the Scene while it plays. */
  nowPlaying(engine: EngineSnapshot | null, mode: ModeId): NowPlaying;
  /**
   * What the view shows for one category: its Mode, the chosen Soundscape (nothing where none
   * is chosen) and that Soundscape's controls and Colour control.
   */
  presented(
    engine: EngineSnapshot | null,
    mode: ModeId,
    chosenId: string | null | undefined,
  ): PresentedSoundscape;
  /** Whether the listener is offered this Preset. */
  isOffered(id: string | null | undefined): boolean;
  isOfferedPreset(preset: ModePreset): boolean;
  /** A Preset's name as the listener sees it (a flagship goes by its Mode's tagline). */
  nameOf(preset: Pick<ModePreset, 'id' | 'mode' | 'name'>): string;
  /** The controls it shows, falling back to the music ones for an unknown Preset. */
  controlsOf(preset: Pick<ModePreset, 'controls'> | null | undefined): readonly SoundscapeControl[];
  /** Its Colour control, if it declares one. */
  colourOf(
    preset: Pick<ModePreset, 'colour'> | null | undefined,
  ): NonNullable<ModePreset['colour']> | null;
}

/**
 * Build the catalogue from the engine's Preset list and, where a surface offers fewer, its own
 * offered list (the app ships every Preset but the flagships). Splitting them keeps the engine
 * able to load a flagship while the listener is offered only the Soundscapes.
 */
export function createSoundscapeCatalogue(
  presets: readonly ModePreset[],
  offered: readonly ModePreset[] = presets.filter(
    (each) => !FLAGSHIP_PRESETS.some((flagship) => flagship.id === each.id),
  ),
): SoundscapeCatalogue {
  const byId = new Map<string, ModePreset>();
  const byMode = new Map<ModeId, ModePreset[]>();
  const offeredByMode = new Map<ModeId, ModePreset[]>();
  const offeredIds = new Set<string>();
  for (const preset of presets) {
    // Duplicate ids: the last one wins, as the engine's own selection does.
    byId.set(preset.id, preset);
    const inMode = byMode.get(preset.mode) ?? [];
    inMode.push(preset);
    byMode.set(preset.mode, inMode);
  }
  for (const preset of offered) {
    offeredIds.add(preset.id);
    const inMode = offeredByMode.get(preset.mode) ?? [];
    inMode.push(preset);
    offeredByMode.set(preset.mode, inMode);
  }
  const flagship = (mode: ModeId): ModePreset | null => byMode.get(mode)?.[0] ?? null;
  const chosen = (mode: ModeId, id: string | null | undefined): ModePreset | null => {
    const preset = id === null || id === undefined ? null : (byId.get(id) ?? null);
    return preset && preset.mode === mode && offeredIds.has(preset.id) ? preset : null;
  };
  const nowPlaying = (engine: EngineSnapshot | null, mode: ModeId): NowPlaying => {
    const copy = MODE_COPY[mode];
    const preset = byId.get(engine?.preset ?? '');
    const scene = engine?.playing ? engine.scene?.name : undefined;
    return {
      mode,
      modeName: copy.name,
      soundscape: scene ?? (preset ? soundscapeName(preset) : copy.tagline),
    };
  };

  return {
    presets,
    offered,
    byId: (id) => (id === null || id === undefined ? null : (byId.get(id) ?? null)),
    inCategory: (mode) => byMode.get(mode) ?? [],
    offeredInCategory: (mode) => offeredByMode.get(mode) ?? [],
    flagship,
    playing: (engine, mode, chosenId = null) =>
      (engine?.preset ? byId.get(engine.preset) : undefined) ??
      (chosenId === null ? undefined : byId.get(chosenId)) ??
      flagship(mode),
    chosen,
    nowPlaying,
    presented(engine, mode, chosenId) {
      const preset = chosen(mode, chosenId);
      const named = nowPlaying(engine?.mode === mode ? engine : null, mode);
      return {
        ...named,
        // Nothing chosen in the category shows no Soundscape; a chosen one shows the playing
        // Scene where it is the one playing, else its own name.
        soundscape: !preset
          ? ''
          : engine?.mode === mode && engine.preset === preset.id
            ? named.soundscape
            : soundscapeName(preset),
        preset,
        controls: controlsOf(preset),
        colour: preset?.colour ?? null,
      };
    },
    isOffered: (id) => (id === null || id === undefined ? false : offeredIds.has(id)),
    isOfferedPreset: (preset) => offeredIds.has(preset.id),
    nameOf: (preset) => soundscapeName(preset),
    controlsOf: (preset) => controlsOf(preset),
    colourOf: (preset) => preset?.colour ?? null,
  };
}

/** The catalogue the app ships: every Preset the engine loads, every Soundscape it offers. */
export const SOUNDSCAPE_CATALOGUE: SoundscapeCatalogue = createSoundscapeCatalogue(PRESETS);
