/**
 * The listener's remembered controls (architecture review, candidate 2): one owner for what
 * the listener moved and how it comes back. Each control has a settings slot, an engine effect
 * and a rule for when it applies. Views only remember the value just moved; this module puts
 * the rest back after a Mode change or an engine start.
 *
 * The engine host's recovery keeps the live state after a lost context in `engine-state.ts`;
 * this module is the only path from settings to the engine.
 */
import {
  MACRO_IDS,
  type EngineSnapshot,
  type MacroId,
  type ModeId,
  type ModePreset,
} from '../../engine/index.ts';
import type { EngineHost } from '../engine-host.ts';
import {
  DEFAULT_BEAT,
  type BeatSetting,
  type NatureSetting,
  type SettingsRepository,
  type UiSettings,
} from '../settings.ts';
import { colourControlFor, toParameter } from './colour.ts';
import { shows } from './controls.ts';
import { natureBlend } from './nature.ts';

/** The macros the Listening view offers; the others belong to the advanced panel. */
export const LISTENING_MACROS = ['intensity', 'texture', 'movement'] as const;
export type ListeningMacro = (typeof LISTENING_MACROS)[number];

/** The neutral macro position: the Mode exactly as designed. */
const DESIGNED = 0.5;

/** When a restore runs: after a Mode or Soundscape change, or after the engine starts. */
export type RestoreWhen = 'mode' | 'start';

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

export function rememberColour(
  repository: SettingsRepository,
  presetId: string,
  value: number,
): void {
  const settings = repository.load();
  repository.save({ ...settings, colours: { ...settings.colours, [presetId]: value } });
}

export function rememberDepth(
  repository: SettingsRepository,
  presetId: string,
  value: number,
): void {
  const settings = repository.load();
  repository.save({ ...settings, depths: { ...settings.depths, [presetId]: value } });
}

/** Set a piece layer's level on the engine and remember it for this piece. */
export function setPieceLayerLevel(
  audio: Pick<EngineHost, 'setPieceLayer'>,
  settings: SettingsRepository,
  piece: string,
  layer: string,
  level: number,
): void {
  audio.setPieceLayer(layer, { level, muted: false });
  rememberPieceLayer(settings, piece, layer, level);
}

export function rememberPieceLayer(
  repository: SettingsRepository,
  piece: string,
  layer: string,
  level: number,
): void {
  const saved = repository.load();
  repository.save({
    ...saved,
    pieceLayers: {
      ...saved.pieceLayers,
      [piece]: { ...saved.pieceLayers[piece], [layer]: level },
    },
  });
}

export function rememberNature(repository: SettingsRepository, setting: NatureSetting): void {
  const saved = repository.load();
  repository.save({ ...saved, nature: setting });
}

/** The Mode's macros, with a control the Soundscape doesn't show playing as designed. */
export function applyRememberedMacros(
  audio: Pick<EngineHost, 'setMacro'>,
  settings: UiSettings,
  mode: ModeId,
  soundscape: ModePreset | null,
): void {
  for (const [id, value] of Object.entries(rememberedMacros(settings, mode))) {
    const hidden =
      (LISTENING_MACROS as readonly string[]).includes(id) &&
      !shows(soundscape, id as ListeningMacro);
    audio.setMacro(id as MacroId, hidden ? DESIGNED : value);
  }
}

/** The Soundscape's remembered beat, if it shows one. */
export function applyRememberedBeat(
  audio: Pick<EngineHost, 'setLayerLevel' | 'setParameter'>,
  settings: UiSettings,
  soundscape: ModePreset | null,
): void {
  const beat =
    soundscape && shows(soundscape, 'beat') ? rememberedBeat(settings, soundscape.id) : null;
  if (beat) applyBeat(audio, beat);
}

/**
 * The remembered colour and depth onto the engine. A value the engine already holds as an
 * override wins (a favourite brings its own); otherwise the remembered value applies. The
 * design's centre isn't applied: untouched, the colour keeps its slow drift.
 */
export function applyRememberedColour(
  audio: Pick<EngineHost, 'getState' | 'setParameter'>,
  settings: SettingsRepository,
  soundscape: ModePreset | null,
): void {
  const control = colourControlFor(soundscape);
  if (!control || !soundscape) return;
  const engine = audio.getState().engine;
  const overrides = engine?.overrides.parameters ?? {};
  const saved = settings.load();
  const remembered = saved.colours[soundscape.id];
  if (remembered !== undefined && overrides[control.parameter] === undefined) {
    audio.setParameter(control.parameter, toParameter(control, remembered));
  }
  if (control.depth) {
    const depth = saved.depths[soundscape.id];
    if (depth !== undefined && overrides[control.depth.parameter] === undefined) {
      audio.setParameter(control.depth.parameter, toParameter(control.depth, depth));
    }
  }
}

/** The remembered piece-layer levels onto the piece now playing, if it has one. */
export function applyRememberedPieceLayers(
  audio: Pick<EngineHost, 'getState' | 'setPieceLayer'>,
  settings: SettingsRepository,
): void {
  const piece = audio.getState().engine?.piece;
  if (!piece?.id) return;
  const remembered = settings.load().pieceLayers[piece.id] ?? {};
  for (const layer of piece.layers) {
    const level = remembered[layer.id];
    if (level !== undefined && level !== layer.level) audio.setPieceLayer(layer.id, { level });
  }
}

/** The Nature blend, only under a Soundscape that shows the blender (ADR 0023). */
export function applyNature(
  audio: Pick<EngineHost, 'setNature'>,
  settings: SettingsRepository,
  soundscape: ModePreset | null,
): void {
  audio.setNature(
    shows(soundscape, 'nature') ? natureBlend({ ...settings.load().nature, on: true }) : null,
  );
}

/**
 * Put back what the listener left for the Soundscape now playing. `mode` follows a Mode or
 * Soundscape change, where the engine cleared its overrides, so the macros and beat return;
 * `start` follows an engine start (a favourite may bring its own macros and overrides), so only
 * the values that don't fight it return.
 */
export function restoreRemembered(
  audio: EngineHost,
  settings: SettingsRepository,
  mode: ModeId,
  soundscape: ModePreset | null,
  when: RestoreWhen,
): void {
  if (when === 'mode') {
    applyRememberedMacros(audio, settings.load(), mode, soundscape);
    applyRememberedBeat(audio, settings.load(), soundscape);
  }
  applyRememberedColour(audio, settings, soundscape);
  applyRememberedPieceLayers(audio, settings);
  applyNature(audio, settings, soundscape);
}
