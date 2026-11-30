/** The Listening view's sound controls remembered per Mode (ticket 03), in the UI settings. */
import { MACRO_IDS, type MacroId, type ModeId } from '../../engine/index.ts';
import type { EngineHost } from '../engine-host.ts';
import {
  DEFAULT_BEAT,
  type BeatSetting,
  type SettingsRepository,
  type UiSettings,
} from '../settings.ts';

/** The macros the Listening view offers; the others belong to the advanced panel. */
export const LISTENING_MACROS = ['intensity', 'texture', 'movement'] as const;
export type ListeningMacro = (typeof LISTENING_MACROS)[number];

/** The neutral macro position: the Mode exactly as designed. */
const DESIGNED = 0.5;

/**
 * A Mode's remembered macros, the design's own (0.5) where none are saved: the three on the
 * Listening view and the three in the advanced panel.
 */
export function rememberedMacros(settings: UiSettings, mode: ModeId): Record<MacroId, number> {
  const saved = settings.macros[mode] ?? {};
  return Object.fromEntries(MACRO_IDS.map((id) => [id, saved[id] ?? DESIGNED])) as Record<
    MacroId,
    number
  >;
}

export { DESIGNED as DESIGNED_MACRO };

export function rememberMacro(
  repository: SettingsRepository,
  mode: ModeId,
  id: MacroId,
  value: number,
): void {
  const settings = repository.load();
  repository.save({
    ...settings,
    macros: { ...settings.macros, [mode]: { ...settings.macros[mode], [id]: value } },
  });
}

/** A Mode's beat as last set, or the design's (none set: null, the Soundscape's own). */
export function rememberedBeat(settings: UiSettings, mode: ModeId): BeatSetting | null {
  return settings.beat[mode] ?? null;
}

/** What the beat controls show for a Mode: its remembered beat, or a beat not yet switched on. */
export function shownBeat(settings: UiSettings, mode: ModeId): BeatSetting {
  return rememberedBeat(settings, mode) ?? DEFAULT_BEAT;
}

export function rememberBeat(
  repository: SettingsRepository,
  mode: ModeId,
  beat: BeatSetting,
): void {
  const settings = repository.load();
  repository.save({ ...settings, beat: { ...settings.beat, [mode]: beat } });
}

/** Back to the Soundscape's own beat in `mode` (the advanced panel's Return to Mode defaults). */
export function forgetBeat(repository: SettingsRepository, mode: ModeId): void {
  const settings = repository.load();
  if (!settings.beat[mode]) return;
  const beat = Object.fromEntries(Object.entries(settings.beat).filter(([id]) => id !== mode));
  repository.save({ ...settings, beat });
}

/** Set the Pulse to `beat`: its Style and tempo, and its level (0 while off). */
export function applyBeat(
  audio: Pick<EngineHost, 'setLayerLevel' | 'setParameter'>,
  beat: BeatSetting,
): void {
  audio.setParameter('pulse.style', beat.style);
  audio.setParameter('pulse.tempo', beat.tempo);
  audio.setLayerLevel('pulse', beat.on ? beat.level : 0);
}

/**
 * Put back what the listener left in `mode`: its macros, and its beat if one was set (a Mode
 * change clears the engine's overrides, so the beat is set again after every one).
 */
export function applyRemembered(
  audio: Pick<EngineHost, 'setMacro' | 'setLayerLevel' | 'setParameter'>,
  settings: UiSettings,
  mode: ModeId,
): void {
  for (const [id, value] of Object.entries(rememberedMacros(settings, mode))) {
    audio.setMacro(id as MacroId, value);
  }
  const beat = rememberedBeat(settings, mode);
  if (beat) applyBeat(audio, beat);
}
