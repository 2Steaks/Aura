/**
 * Preset selection for the facade (sound design, handoff 3): resolves a Mode and an optional
 * Preset id to the Soundscape the engine should load.
 *
 * Precedence is deliberate and backwards compatible:
 * - an explicit `soundscapes[mode]` (the handoff 2 option) always wins for that Mode's default,
 *   so existing tests and callers see exactly what they asked for;
 * - otherwise the Mode's first Preset is its default (the flagship);
 * - otherwise the neutral Soundscape, as before.
 *
 * Asking for a Preset id only ever selects a Preset of that Mode. An unknown id, or one from a
 * different Mode, selects nothing; the caller leaves the current sound alone.
 */
import type { Soundscape, SoundscapeInput } from '../soundscape/soundscape.ts';
import { validateSoundscape } from '../soundscape/validate.ts';
import type { ModeId } from './mode.ts';
import type { NatureScene } from '../nature/grid.ts';
import type { RecordedLane } from '../recorded/recorded-bus.ts';
import type { Piece } from '../manifest/player.ts';
import type { ModePreset, SceneDefinition, SoundscapeKind } from './mode-definition.ts';
import { settlePreset } from './soundscape-kind.ts';

/** A resolved Soundscape and the Preset it came from, if any. */
export interface SelectedPreset {
  readonly soundscape: Soundscape;
  /** The Preset id, or null when the Soundscape came from the plain `soundscapes` option. */
  readonly presetId: string | null;
  /** What it is made of, settled once from its Preset (or music for a plain Soundscape). */
  readonly kind: SoundscapeKind;
  /** The Preset's own Scenes, in place of the Mode's (ADR 0018); absent for most. */
  readonly scenes?: readonly SceneDefinition[];
  /** The Preset's designed nature scene (ADR 0024); absent for most. */
  readonly nature?: NatureScene;
  /** The Preset's recorded lanes (ADR 0025, ADR 0026); absent for most. */
  readonly recorded?: readonly RecordedLane[];
  /** The Preset's aura-studio piece (ADR 0027); absent for most. */
  readonly piece?: Piece;
  /** The Preset's rendered noise bed for phones (ADR 0031); absent for most. */
  readonly noiseBed?: { readonly asset: string };
  /**
   * The listener's Nature blend moves this Preset's scene (a Nature Soundscape, ticket 05): it
   * carries a scene and shows the Nature control.
   */
  readonly blendMovesScene?: boolean;
}

export interface PresetSelection {
  /** The Mode's default: explicit soundscape, else its first Preset, else neutral. */
  defaultFor(mode: ModeId): SelectedPreset;
  /** A specific Preset of this Mode, or null if it does not exist or belongs to another Mode. */
  byId(mode: ModeId, presetId: string): SelectedPreset | null;
}

/**
 * Build the selection from the facade's Preset list and plain `soundscapes` map. Every Preset
 * is validated once here (clamped to the engine-safe bounds), so selection later is a map
 * lookup, not work on the audio path. A Preset for an unknown Mode is ignored; for duplicate
 * ids, the last one wins.
 */
export function createPresetSelection(
  presets: readonly ModePreset[],
  soundscapes: Partial<Record<ModeId, SoundscapeInput>>,
): PresetSelection {
  const neutral = validateSoundscape();
  const byMode = new Map<ModeId, Map<string, SelectedPreset>>();
  for (const preset of presets) {
    const existing = byMode.get(preset.mode) ?? new Map<string, SelectedPreset>();
    const settled = settlePreset(preset);
    existing.set(preset.id, {
      soundscape: validateSoundscape(preset.soundscape),
      presetId: preset.id,
      kind: settled.kind,
      ...(settled.scenes ? { scenes: settled.scenes } : {}),
      ...(preset.nature ? { nature: preset.nature } : {}),
      ...(preset.recorded ? { recorded: preset.recorded } : {}),
      ...(preset.piece ? { piece: preset.piece } : {}),
      ...(preset.noiseBed ? { noiseBed: preset.noiseBed } : {}),
      ...(settled.blendMovesScene ? { blendMovesScene: true } : {}),
    });
    byMode.set(preset.mode, existing);
  }
  const explicit = new Map<ModeId, Soundscape>();
  for (const [mode, input] of Object.entries(soundscapes) as [
    ModeId,
    SoundscapeInput | undefined,
  ][]) {
    if (input) explicit.set(mode, validateSoundscape(input));
  }

  return {
    defaultFor(mode) {
      const explicitSoundscape = explicit.get(mode);
      if (explicitSoundscape)
        return { soundscape: explicitSoundscape, presetId: null, kind: 'music' };
      const first = byMode.get(mode)?.values().next();
      if (first && !first.done) return first.value;
      return { soundscape: neutral, presetId: null, kind: 'music' };
    },
    byId(mode, presetId) {
      return byMode.get(mode)?.get(presetId) ?? null;
    },
  };
}
