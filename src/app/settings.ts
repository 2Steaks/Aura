/**
 * The UI's own settings (handoff 5): small, non-sensitive preferences about how the interface
 * behaves, kept on this device. Personal sound data (feedback, sessions, favourites, the
 * profile) is personalisation's, never here. Behind a repository so tests use memory and the
 * app uses the Local Store (`storage.ts`).
 */
import {
  DEFAULT_NATURE_LEVEL,
  MACRO_IDS,
  MODE_IDS,
  MOVED_PRESETS,
  PULSE_STYLES,
  type MacroId,
  type ModeId,
} from '../engine/index.ts';
import type { Platform } from './settings-screen/background.ts';
import { SOUNDSCAPE_CATALOGUE, type SoundscapeCatalogue } from './soundscape-catalogue.ts';

export type VisualisationSetting = 'full' | 'dim' | 'off';

/** The Pulse Layer as the beat controls set it (ADR 0019). */
export interface BeatSetting {
  readonly on: boolean;
  /** Index into the engine's `PULSE_STYLES`. */
  readonly style: number;
  /** 0–1 through the Style's own tempo range. */
  readonly tempo: number;
  /** The Pulse's Layer level while on, 0–1. */
  readonly level: number;
}

/** A beat switched on for the first time: the first Style, mid-tempo, clearly but softly there. */
export const DEFAULT_BEAT: BeatSetting = { on: false, style: 0, tempo: 0.5, level: 0.8 };
export type ReducedMotionSetting = 'system' | 'on' | 'off';

export interface UiSettings {
  /** The Mode the listener last chose: the one the app opens in. */
  readonly mode: ModeId;
  /**
   * The Soundscape chosen in each category, by Preset id. Nothing plays in a category until one
   * is chosen there (2026-12-07); the view ignores a choice no longer offered.
   */
  readonly soundscapes: Readonly<Partial<Record<ModeId, string>>>;
  /** Last-used macro positions per Mode (0–1), restored on returning to a Mode. */
  readonly macros: Readonly<Partial<Record<ModeId, Partial<Record<MacroId, number>>>>>;
  /**
   * The beat as the listener last set it for each Soundscape (by Preset id), restored on
   * returning to it. A Soundscape without an entry plays its own beat (ADHD's is on).
   */
  readonly beat: Readonly<Record<string, BeatSetting>>;
  /** Master volume, 0–1, separate from intensity. */
  readonly volume: number;
  /**
   * The Colour control (0–1) per Preset that offers one, by Preset id: the slider, or across a
   * Colour field. A slider's value is the field's position across, so it carries over.
   */
  readonly colours: Readonly<Record<string, number>>;
  /** Down a Colour field (0 light, 1 deep), per Preset, by id (soundscape-library ticket 03). */
  readonly depths: Readonly<Record<string, number>>;
  /**
   * A aura-studio piece's layer levels (ADR 0027), 0–1, by piece id then layer id: only
   * the layers the listener moved. Restored when the piece plays again.
   */
  readonly pieceLayers: Readonly<Record<string, Readonly<Record<string, number>>>>;
  /**
   * The Nature blender (ADR 0021): on or off, where the marker was left (0–1 across and down
   * the grid) and nature's level, kept across Modes like the volume.
   */
  readonly nature: NatureSetting;
  readonly sessionTimerVisible: boolean;
  /** Seconds of inactivity before the controls fade back (Sleep uses less). */
  readonly autoHideSeconds: number;
  readonly visualisation: VisualisationSetting;
  readonly reducedMotion: ReducedMotionSetting;
  /** Default sleep timer, minutes. */
  readonly sleepTimerMinutes: number;
  /** How long the sound takes to wind down at the timer's end, minutes (the engine's 2–5). */
  readonly sleepFadeMinutes: number;
  /** Keep the screen awake while playing, where the browser supports it. */
  readonly keepAwake: boolean;
  /**
   * Battery saver: the engine's reduced quality tier (fewer pad voices and panners, sparser
   * texture, the algorithmic room). On by default on phones and tablets (`defaultBatterySaver`).
   */
  readonly batterySaver: boolean;
  /** A change of headphones or speakers while playing: pause (default) or keep playing. */
  readonly devicePolicy: 'pause' | 'continue';
}

/**
 * Battery saver starts on for phones and tablets: their audio thread has the least headroom,
 * and a glitch-free sound matters more there than the full tier's last few voices (ADR 0020).
 * The listener can still turn it off; the choice is kept like any other setting.
 */
export function defaultBatterySaver(platform: Platform): boolean {
  return platform !== 'desktop';
}

export interface NatureSetting {
  readonly on: boolean;
  readonly x: number;
  readonly y: number;
  readonly level: number;
}

/** The designed defaults for one platform: a phone starts with the battery saver on. */
export function defaultUiSettings(platform: Platform): UiSettings {
  return {
    mode: 'deep-focus',
    soundscapes: {},
    macros: {},
    beat: {},
    volume: 0.8,
    colours: {},
    depths: {},
    pieceLayers: {},
    // Off until the listener turns it on; then it opens on rain (middle right).
    nature: { on: false, x: 1, y: 0.5, level: DEFAULT_NATURE_LEVEL },
    sessionTimerVisible: true,
    autoHideSeconds: 6,
    visualisation: 'full',
    reducedMotion: 'system',
    sleepTimerMinutes: 45,
    sleepFadeMinutes: 3,
    keepAwake: false,
    devicePolicy: 'pause',
    batterySaver: defaultBatterySaver(platform),
  };
}

/**
 * The deterministic defaults (desktop) for tests and any caller without a codec. Production
 * builds a codec from `detectPlatform()` instead, so a phone starts with the battery saver on.
 */
export const DEFAULT_UI_SETTINGS: UiSettings = defaultUiSettings('desktop');

export const AUTO_HIDE_SECONDS = { min: 3, max: 30 } as const;
export const SLEEP_TIMER_MINUTES = { min: 5, max: 240 } as const;
export const SLEEP_FADE_MINUTES = { min: 2, max: 5 } as const;

/**
 * The one description of the settings' stored form (architecture review): the defaults for a
 * platform, and how anything stored becomes safe, typed settings. The platform is an input,
 * never read from `navigator` at import time, so a phone and a test can be told apart.
 */
export interface SettingsCodec {
  readonly defaults: UiSettings;
  decode(stored: unknown): UiSettings;
  encode(settings: UiSettings): UiSettings;
}

export function createSettingsCodec({
  platform,
  catalogue = SOUNDSCAPE_CATALOGUE,
}: {
  readonly platform: Platform;
  readonly catalogue?: SoundscapeCatalogue;
}): SettingsCodec {
  const defaults = defaultUiSettings(platform);
  return {
    defaults,
    decode: (stored) => decodeSettings(stored, defaults, catalogue),
    // The stored form is the typed value today; the codec owns it if that ever changes.
    encode: (settings) => settings,
  };
}

export interface SettingsRepository {
  /** The designed defaults for this device (used by "delete everything"). */
  readonly defaults: UiSettings;
  /** Anything stored, made safe, exactly as the codec says. */
  decode(stored: unknown): UiSettings;
  /** The current settings: the same object until the next save, so React can subscribe. */
  load(): UiSettings;
  save(settings: UiSettings): void;
  /**
   * Use settings that were already written elsewhere (a whole-file import writes personal data
   * and preferences in one transaction): update memory and listeners, write nothing.
   */
  adopt(settings: UiSettings): void;
  /** Called after every save. */
  subscribe(listener: () => void): () => void;
}

const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

const pick = <T extends string>(value: unknown, options: readonly T[], fallback: T): T =>
  options.includes(value as T) ? (value as T) : fallback;

/** Anything stored, made safe: unknown or out-of-range values fall back to the defaults. */
/** The stored per-category choices, keeping only Presets that still exist in that category. */
function chosenSoundscapes(
  stored: unknown,
  catalogue: SoundscapeCatalogue,
): Partial<Record<ModeId, string>> {
  const chosen: Partial<Record<ModeId, string>> = {};
  if (typeof stored !== 'object' || stored === null) return chosen;
  for (const [mode, id] of Object.entries(stored as Record<string, unknown>)) {
    const preset = catalogue.byId(typeof id === 'string' ? id : null);
    if (preset && preset.mode === mode) {
      chosen[mode as ModeId] = id as string;
    }
  }
  return chosen;
}

/** Deprecated-free convenience for tests and legacy reads: desktop defaults, one decode. */
export function readSettings(
  stored: unknown,
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): UiSettings {
  return decodeSettings(stored, DEFAULT_UI_SETTINGS, catalogue);
}

function decodeSettings(
  stored: unknown,
  d: UiSettings,
  catalogue: SoundscapeCatalogue,
): UiSettings {
  const raw = (typeof stored === 'object' && stored !== null ? stored : {}) as Record<
    string,
    unknown
  >;
  const macros: Partial<Record<ModeId, Partial<Record<MacroId, number>>>> = {};
  const rawMacros = (typeof raw.macros === 'object' && raw.macros !== null ? raw.macros : {}) as
    Record<string, unknown> | undefined;
  for (const mode of MODE_IDS) {
    const each = rawMacros?.[mode];
    if (typeof each !== 'object' || each === null) continue;
    const values: Partial<Record<MacroId, number>> = {};
    for (const id of MACRO_IDS) {
      const value = (each as Record<string, unknown>)[id];
      if (typeof value === 'number' && Number.isFinite(value)) values[id] = clamp(value, 0, 1, 0.5);
    }
    macros[mode] = values;
  }
  const beat: Record<string, BeatSetting> = {};
  const rawBeat = (typeof raw.beat === 'object' && raw.beat !== null ? raw.beat : {}) as Record<
    string,
    unknown
  >;
  for (const [soundscape, each] of Object.entries(rawBeat)) {
    if (typeof each !== 'object' || each === null) continue;
    const value = each as Record<string, unknown>;
    // A moved Preset's beat moves with it (ADHD, ticket 04).
    beat[MOVED_PRESETS[soundscape]?.preset ?? soundscape] = {
      on: value.on === true,
      style: Math.round(clamp(value.style, 0, PULSE_STYLES.length - 1, DEFAULT_BEAT.style)),
      tempo: clamp(value.tempo, 0, 1, DEFAULT_BEAT.tempo),
      level: clamp(value.level, 0, 1, DEFAULT_BEAT.level),
    };
  }
  const perPreset = (stored: unknown) => {
    const values: Record<string, number> = {};
    if (typeof stored !== 'object' || stored === null) return values;
    for (const [id, value] of Object.entries(stored as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value)) values[id] = clamp(value, 0, 1, 0.5);
    }
    return values;
  };
  const nature = (
    typeof raw.nature === 'object' && raw.nature !== null ? raw.nature : {}
  ) as Record<string, unknown>;
  return {
    mode: pick(raw.mode, MODE_IDS, d.mode),
    soundscapes: chosenSoundscapes(raw.soundscapes, catalogue),
    macros,
    beat,
    volume: clamp(raw.volume, 0, 1, d.volume),
    colours: perPreset(raw.colours),
    depths: perPreset(raw.depths),
    pieceLayers: Object.fromEntries(
      Object.entries(
        typeof raw.pieceLayers === 'object' && raw.pieceLayers !== null ? raw.pieceLayers : {},
      ).map(([piece, layers]) => [piece, perPreset(layers)]),
    ),
    nature: {
      on: typeof nature.on === 'boolean' ? nature.on : d.nature.on,
      x: clamp(nature.x, 0, 1, d.nature.x),
      y: clamp(nature.y, 0, 1, d.nature.y),
      level: clamp(nature.level, 0, 1, d.nature.level),
    },
    sessionTimerVisible:
      typeof raw.sessionTimerVisible === 'boolean'
        ? raw.sessionTimerVisible
        : d.sessionTimerVisible,
    autoHideSeconds: clamp(
      raw.autoHideSeconds,
      AUTO_HIDE_SECONDS.min,
      AUTO_HIDE_SECONDS.max,
      d.autoHideSeconds,
    ),
    visualisation: pick(raw.visualisation, ['full', 'dim', 'off'], d.visualisation),
    reducedMotion: pick(raw.reducedMotion, ['system', 'on', 'off'], d.reducedMotion),
    sleepTimerMinutes: clamp(
      raw.sleepTimerMinutes,
      SLEEP_TIMER_MINUTES.min,
      SLEEP_TIMER_MINUTES.max,
      d.sleepTimerMinutes,
    ),
    sleepFadeMinutes: clamp(
      raw.sleepFadeMinutes,
      SLEEP_FADE_MINUTES.min,
      SLEEP_FADE_MINUTES.max,
      d.sleepFadeMinutes,
    ),
    keepAwake: typeof raw.keepAwake === 'boolean' ? raw.keepAwake : d.keepAwake,
    batterySaver: typeof raw.batterySaver === 'boolean' ? raw.batterySaver : d.batterySaver,
    devicePolicy: pick(raw.devicePolicy, ['pause', 'continue'], d.devicePolicy),
  };
}

/**
 * Settings held in memory, optionally written through to `persist` after each save. Reads come
 * from memory, so `load` is cheap and stable between saves.
 */
function createSettings(
  codec: SettingsCodec,
  initial: UiSettings,
  persist: (settings: UiSettings) => void = () => {},
): SettingsRepository {
  let settings = codec.decode(initial);
  const listeners = new Set<() => void>();
  const adopt = (next: UiSettings) => {
    settings = codec.decode(next);
    for (const listener of listeners) listener();
  };
  return {
    defaults: codec.defaults,
    decode: codec.decode,
    load: () => settings,
    save(next) {
      adopt(next);
      persist(codec.encode(settings));
    },
    adopt,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function createMemorySettings(
  initial: Partial<UiSettings> = {},
  catalogue: SoundscapeCatalogue = SOUNDSCAPE_CATALOGUE,
): SettingsRepository {
  // Tests are deterministic: desktop defaults unless a test passes an explicit repository.
  const codec = createSettingsCodec({ platform: 'desktop', catalogue });
  return createSettings(codec, { ...codec.defaults, ...initial });
}

/** Where versions before the Local Store kept these settings (carried over, then removed). */
export const SETTINGS_KEY = 'aura.ui-settings';
