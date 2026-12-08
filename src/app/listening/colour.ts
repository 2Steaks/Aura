/**
 * The Colour control (Coloured noise): a Preset that declares `colour` gets a slider in Sound
 * controls, 0–1, mapped onto one of its Parameters within a checked range. The value is
 * remembered per Preset, and applied as an override whenever that Preset starts.
 */
import type { ColourAxis, EngineSnapshot, ModePreset } from '../../engine/index.ts';
import type { EngineHost } from '../engine-host.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from '../soundscape-catalogue.ts';
import type { SettingsRepository } from '../settings.ts';

export type ColourControl = NonNullable<ModePreset['colour']>;

/** The slider's centre: the design's own colour. */
export const DESIGNED_COLOUR = 0.5;

export function colourControlFor(
  soundscape: Pick<ModePreset, 'colour'> | null | undefined,
): ColourControl | null {
  return soundscape?.colour ?? null;
}

/** Slider to Parameter, linear in each half: its centre is the design's own value. */
export function toParameter(control: ColourAxis, slider: number): number {
  const at = Math.min(1, Math.max(0, slider));
  return at <= 0.5
    ? control.min + (control.centre - control.min) * (at / 0.5)
    : control.centre + (control.max - control.centre) * ((at - 0.5) / 0.5);
}

/** Parameter to slider, the inverse. */
export function toSlider(control: ColourAxis, value: number): number {
  const at =
    value <= control.centre
      ? (0.5 * (value - control.min)) / (control.centre - control.min)
      : 0.5 + (0.5 * (value - control.centre)) / (control.max - control.centre);
  return Math.min(1, Math.max(0, at));
}

/** Where the slider sits: the engine's override if set, else the remembered value. */
export function colourOf(
  engine: EngineSnapshot | null,
  control: ColourAxis,
  presetId: string,
  settings: SettingsRepository,
): number {
  const override = engine?.overrides.parameters[control.parameter];
  if (override !== undefined) return toSlider(control, override);
  return settings.load().colours[presetId] ?? DESIGNED_COLOUR;
}

/** Where a Colour field's marker sits down it, as `colourOf` across it. */
export function depthOf(
  engine: EngineSnapshot | null,
  depth: ColourAxis,
  presetId: string,
  settings: SettingsRepository,
): number {
  const override = engine?.overrides.parameters[depth.parameter];
  if (override !== undefined) return toSlider(depth, override);
  return settings.load().depths[presetId] ?? DESIGNED_COLOUR;
}

/**
 * The remembered colour onto the engine for the Preset now playing, unless it already holds
 * one (a favourite brings its own). The design's centre isn't applied: untouched, the colour
 * keeps its slow drift.
 */
export function applyRememberedColour(
  audio: EngineHost,
  settings: SettingsRepository,
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): void {
  const engine = audio.getState().engine;
  const soundscape = catalogue.byId(engine?.preset);
  const control = colourControlFor(soundscape);
  if (!engine?.preset || !control) return;
  if (engine.overrides.parameters[control.parameter] !== undefined) return;
  const saved = settings.load();
  const remembered = saved.colours[engine.preset];
  if (remembered !== undefined)
    audio.setParameter(control.parameter, toParameter(control, remembered));
  const depth = saved.depths[engine.preset];
  if (control.depth && depth !== undefined) {
    audio.setParameter(control.depth.parameter, toParameter(control.depth, depth));
  }
}
