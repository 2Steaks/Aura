/**
 * The Soundscape's kind, decided once (architecture review, candidate 3). The combination of
 * optional fields used to carry the meaning: `designedPreset` decided music versus not,
 * selection inferred whether the Nature blend moves the scene, acceptance picked a profile
 * from `nature`/`piece`/`acceptance`, and the app had its own control fallback. This module
 * settles all of it in one place. Later modules read these facts, not field presence.
 *
 * No ADR conflict: it keeps ADR 0028's "no Mode music → nature acceptance" and ADR 0023's
 * controls-as-data, and preserves the ADR 0026/0027 combinations.
 */
import type {
  ModePreset,
  SceneDefinition,
  SoundscapeControl,
  SoundscapeKind,
} from './mode-definition.ts';

/** What a Preset is, and the consequences that follow from it. */
export interface SettledSoundscape {
  readonly kind: SoundscapeKind;
  /** The controls the listener sees; the Preset's own list, else its kind's. */
  readonly controls: readonly SoundscapeControl[];
  /** Its own Scenes, or undefined to use the Mode's; [] when it has none. */
  readonly scenes: readonly SceneDefinition[] | undefined;
  /** The acceptance profile family: the Mode's, or nature's for non-music material. */
  readonly acceptance: 'mode' | 'nature';
  /** Whether the listener's Nature blend moves this Soundscape's designed scene. */
  readonly blendMovesScene: boolean;
}

const MUSIC_CONTROLS: readonly SoundscapeControl[] = ['intensity', 'texture', 'movement', 'beat'];
const KIND_CONTROLS: Readonly<Record<SoundscapeKind, readonly SoundscapeControl[]>> = {
  music: MUSIC_CONTROLS,
  'noise-bed': ['colour'],
  nature: ['nature'],
  piece: [],
  recordings: [],
};

/** The controls a kind shows when the Preset gives no list (tests and ad-hoc Presets). */
export function controlsForKind(kind: SoundscapeKind): readonly SoundscapeControl[] {
  return KIND_CONTROLS[kind];
}

/**
 * The kind, from the explicit decision or inferred for an ad-hoc Preset. A designed Soundscape
 * without the Mode's music sets `scenes: []`; that is the mark of recordings or a piece alone.
 */
export function kindOf(
  preset: Pick<ModePreset, 'kind' | 'scenes' | 'nature' | 'recorded' | 'piece' | 'noiseBed'>,
): SoundscapeKind {
  if (preset.kind) return preset.kind;
  if (preset.nature) return 'nature';
  if (preset.noiseBed) return 'noise-bed';
  if (preset.scenes?.length === 0) return preset.piece ? 'piece' : 'recordings';
  return 'music';
}

/** The Preset's kind and every consequence of it, together. */
export function settlePreset(preset: ModePreset): SettledSoundscape {
  const kind = kindOf(preset);
  const controls = preset.controls ?? KIND_CONTROLS[kind];
  return {
    kind,
    controls,
    // The Preset's own Scenes win; a designed non-music Soundscape sets [] to mean none.
    scenes: preset.scenes ?? (kind === 'music' ? undefined : []),
    acceptance: kind === 'music' || kind === 'noise-bed' ? 'mode' : 'nature',
    blendMovesScene: kind === 'nature' && controls.includes('nature'),
  };
}
