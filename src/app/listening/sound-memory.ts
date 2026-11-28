/** The Listening view's sound controls remembered per Mode (ticket 03), in the UI settings. */
import type { MacroId, ModeId } from '../../engine/index.ts';
import type { SettingsRepository, UiSettings } from '../settings.ts';

/** The macros the Listening view offers; the others belong to the advanced panel. */
export const LISTENING_MACROS = ['intensity', 'texture', 'movement'] as const;
export type ListeningMacro = (typeof LISTENING_MACROS)[number];

/** The neutral macro position: the Mode exactly as designed. */
const DESIGNED = 0.5;

/** A Mode's remembered sound controls, the design's own where none are saved. */
export function rememberedMacros(
  settings: UiSettings,
  mode: ModeId,
): Record<ListeningMacro, number> {
  const saved = settings.macros[mode] ?? {};
  return {
    intensity: saved.intensity ?? DESIGNED,
    texture: saved.texture ?? DESIGNED,
    movement: saved.movement ?? DESIGNED,
  };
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
