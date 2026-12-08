/** The Listening view's sound controls remembered per Mode (ticket 03), in the UI settings. */
import {
  MACRO_IDS,
  type EngineSnapshot,
  type MacroId,
  type ModeId,
  type ModePreset,
} from '../../engine/index.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from '../soundscape-catalogue.ts';
import type { EngineHost } from '../engine-host.ts';
import { shows } from './controls.ts';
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

/**
 * The Soundscape a control is remembered for: the one playing, or the Mode's flagship before
 * anything plays (the app opens a Mode on its flagship).
 */
export function soundscapeOf(
  engine: EngineSnapshot | null,
  mode: ModeId,
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
  chosen: string | null = null,
): ModePreset | null {
  return catalogue.byId(engine?.preset) ?? catalogue.byId(chosen) ?? catalogue.flagship(mode);
}

/** A Soundscape's beat as last set, or null where the listener never set one (its own plays). */
export function rememberedBeat(
  settings: UiSettings,
  soundscape: string | null,
): BeatSetting | null {
  return soundscape === null ? null : (settings.beat[soundscape] ?? null);
}

/**
 * What the beat controls show: the beat as set for this Soundscape; else the Soundscape's own,
 * as the engine plays it (ADHD's beat is on by design); else a beat not yet switched on.
 */
export function shownBeat(
  settings: UiSettings,
  soundscape: string | null,
  engine: EngineSnapshot | null,
): BeatSetting {
  const remembered = rememberedBeat(settings, soundscape);
  if (remembered) return remembered;
  if (soundscape === null || engine?.preset !== soundscape) return DEFAULT_BEAT;
  const level = engine.layerLevels.pulse;
  return {
    on: level > 0,
    style: Math.round(engine.parameters['pulse.style']),
    tempo: engine.parameters['pulse.tempo'],
    level: level > 0 ? level : DEFAULT_BEAT.level,
  };
}

export function rememberBeat(
  repository: SettingsRepository,
  soundscape: string,
  beat: BeatSetting,
): void {
  const settings = repository.load();
  repository.save({ ...settings, beat: { ...settings.beat, [soundscape]: beat } });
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
 * Put back what the listener left: the Mode's macros, and the Soundscape's beat if one was set
 * (a Mode or Soundscape change clears the engine's overrides, so it is set again after each).
 * A Listening macro the Soundscape doesn't show plays as designed, and a beat it doesn't show
 * isn't set (ADR 0023): nothing plays that the listener has no control over.
 * `soundscape` defaults to the Mode's flagship, which a Mode opens on.
 */
export function applyRemembered(
  audio: Pick<EngineHost, 'setMacro' | 'setLayerLevel' | 'setParameter'>,
  settings: UiSettings,
  mode: ModeId,
  soundscape: ModePreset | null = soundscapeOf(null, mode),
): void {
  for (const [id, value] of Object.entries(rememberedMacros(settings, mode))) {
    const hidden =
      (LISTENING_MACROS as readonly string[]).includes(id) &&
      !shows(soundscape, id as ListeningMacro);
    audio.setMacro(id as MacroId, hidden ? DESIGNED : value);
  }
  const beat =
    soundscape && shows(soundscape, 'beat') ? rememberedBeat(settings, soundscape.id) : null;
  if (beat) applyBeat(audio, beat);
}
