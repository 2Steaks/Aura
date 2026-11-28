/** The Listening view's sound controls remembered per Mode (ticket 03), in the UI settings. */
import { MACRO_IDS, type MacroId, type ModeId } from '../../engine/index.ts';
import type { SettingsRepository, UiSettings } from '../settings.ts';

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
