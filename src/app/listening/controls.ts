/**
 * Which controls a Soundscape shows (ADR 0023): its own list from the catalogue. A Soundscape
 * the catalogue doesn't know (one built in a test) shows the music controls.
 */
import {
  controlsForKind,
  kindOf,
  type ModePreset,
  type SoundscapeControl,
} from '../../engine/index.ts';

/** A resolved Preset or null; its controls list and, failing that, its kind are read. */
export type ShownSoundscape =
  | Pick<ModePreset, 'controls' | 'kind' | 'scenes' | 'nature' | 'recorded' | 'piece' | 'noiseBed'>
  | null
  | undefined;

export function controlsOf(soundscape: ShownSoundscape): readonly SoundscapeControl[] {
  if (!soundscape) return controlsForKind('music');
  return soundscape.controls ?? controlsForKind(kindOf(soundscape));
}

export function shows(soundscape: ShownSoundscape, control: SoundscapeControl): boolean {
  return controlsOf(soundscape).includes(control);
}
