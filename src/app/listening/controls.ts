/**
 * Which controls a Soundscape shows (ADR 0023): its own list from the catalogue. A Soundscape
 * the catalogue doesn't know (one built in a test) shows the music controls.
 */
import { PRESETS, type SoundscapeControl } from '../../engine/index.ts';

const MUSIC: readonly SoundscapeControl[] = ['intensity', 'texture', 'movement', 'beat', 'nature'];

export function controlsOf(soundscape: string | null | undefined): readonly SoundscapeControl[] {
  return PRESETS.find((each) => each.id === soundscape)?.controls ?? MUSIC;
}

export function shows(soundscape: string | null | undefined, control: SoundscapeControl): boolean {
  return controlsOf(soundscape).includes(control);
}
