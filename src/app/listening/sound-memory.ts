/** The Listening view's sound controls remembered per Mode (ticket 03), in the UI settings. */
import {
  FLAGSHIP_PRESETS,
  MACRO_IDS,
  type EngineSnapshot,
  type MacroId,
  type ModeId,
} from '../../engine/index.ts';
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

/**
 * The Soundscape a beat is remembered for: the one playing, or the Mode's flagship before
 * anything plays (the app opens a Mode on its flagship).
 */
export function soundscapeOf(engine: EngineSnapshot | null, mode: ModeId): string {
  return engine?.preset ?? FLAGSHIP_PRESETS.find((each) => each.mode === mode)?.id ?? mode;
}

/** A Soundscape's beat as last set, or null where the listener never set one (its own plays). */
export function rememberedBeat(settings: UiSettings, soundscape: string): BeatSetting | null {
  return settings.beat[soundscape] ?? null;
}

/**
 * What the beat controls show: the beat as set for this Soundscape; else the Soundscape's own,
 * as the engine plays it (ADHD's beat is on by design); else a beat not yet switched on.
 */
export function shownBeat(
  settings: UiSettings,
  soundscape: string,
  engine: EngineSnapshot | null,
): BeatSetting {
  const remembered = rememberedBeat(settings, soundscape);
  if (remembered) return remembered;
  if (engine?.preset !== soundscape) return DEFAULT_BEAT;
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

/** Back to the Soundscape's own beat (the advanced panel's Return to Mode defaults). */
export function forgetBeat(repository: SettingsRepository, soundscape: string): void {
  const settings = repository.load();
  if (!settings.beat[soundscape]) return;
  const beat = Object.fromEntries(
    Object.entries(settings.beat).filter(([id]) => id !== soundscape),
  );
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
  soundscape: string = soundscapeOf(null, mode),
): void {
  for (const [id, value] of Object.entries(rememberedMacros(settings, mode))) {
    const hidden =
      (LISTENING_MACROS as readonly string[]).includes(id) &&
      !shows(soundscape, id as ListeningMacro);
    audio.setMacro(id as MacroId, hidden ? DESIGNED : value);
  }
  const beat = shows(soundscape, 'beat') ? rememberedBeat(settings, soundscape) : null;
  if (beat) applyBeat(audio, beat);
}
