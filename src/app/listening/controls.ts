/**
 * Which controls a Soundscape shows (ADR 0023): its own list from the catalogue. A Soundscape
 * the catalogue doesn't know (one built in a test) shows the music controls.
 */
import type { ModePreset, SoundscapeControl } from '../../engine/index.ts';

const MUSIC: readonly SoundscapeControl[] = ['intensity', 'texture', 'movement', 'beat'];

/** A resolved Preset or null; only its controls list is read. */
export type ShownSoundscape = Pick<ModePreset, 'controls'> | null | undefined;

export function controlsOf(soundscape: ShownSoundscape): readonly SoundscapeControl[] {
  return soundscape?.controls ?? MUSIC;
}

export function shows(soundscape: ShownSoundscape, control: SoundscapeControl): boolean {
  return controlsOf(soundscape).includes(control);
}
