/**
 * The listener's controls, one table (architecture review, candidate 2): every control has a
 * row naming where its value is remembered, where a lost engine's snapshot carries it, and
 * which engine calls put it back. The table is applied two ways — from settings after a Mode
 * change or a start, and from a snapshot after the Audio Lifecycle loses the context — so the
 * overlapping rows (macros, Nature, piece layers) are written once.
 *
 * Views only remember the value just moved; this module owns the precedence. A favourite's own
 * override still wins over a remembered colour, axis by axis, and a piece layer only comes back
 * when the piece now playing is the one it was saved for.
 */
import {
  MACRO_IDS,
  type Engine,
  type EngineSnapshot,
  type LayerId,
  type MacroId,
  type ModeId,
  type ModePreset,
  type NatureBlend,
  type ParameterId,
  type PieceLayerSetting,
  type PreferenceBias,
  type QualityTier,
} from '../engine/index.ts';
import type { EngineHost } from './engine-host.ts';
import {
  DEFAULT_BEAT,
  type BeatSetting,
  type NatureSetting,
  type SettingsRepository,
  type UiSettings,
} from './settings.ts';
import { colourControlFor, toParameter } from './listening/colour.ts';
import { shows } from './listening/controls.ts';
import { natureBlend } from './listening/nature.ts';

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

/**
 * One engine change a control row produces. The same calls serve a settings restore (through
 * the host) and a lost-context recovery (directly on the new engine).
 */
type ControlCall =
  | { readonly kind: 'mode'; readonly mode: ModeId; readonly preset?: string }
  | { readonly kind: 'macro'; readonly id: MacroId; readonly value: number }
  | { readonly kind: 'layer'; readonly id: LayerId; readonly value: number }
  | { readonly kind: 'parameter'; readonly id: ParameterId; readonly value: number }
  | { readonly kind: 'nature'; readonly blend: NatureBlend | null }
  | {
      readonly kind: 'pieceLayer';
      readonly id: string;
      readonly setting: Partial<PieceLayerSetting>;
    }
  | { readonly kind: 'volume'; readonly value: number }
  | { readonly kind: 'tier'; readonly value: QualityTier }
  | { readonly kind: 'bias'; readonly value: PreferenceBias };

/** What both an engine and the host offer the table. */
type ControlTarget = Pick<
  EngineHost,
  | 'setMode'
  | 'setMacro'
  | 'setLayerLevel'
  | 'setParameter'
  | 'setNature'
  | 'setPieceLayer'
  | 'setVolume'
  | 'setQualityTier'
  | 'setPreferenceBias'
>;

function applyCall(target: ControlTarget, call: ControlCall): void {
  switch (call.kind) {
    case 'mode':
      target.setMode(call.mode, call.preset);
      return;
    case 'macro':
      target.setMacro(call.id, call.value);
      return;
    case 'layer':
      target.setLayerLevel(call.id, call.value);
      return;
    case 'parameter':
      target.setParameter(call.id, call.value);
      return;
    case 'nature':
      target.setNature(call.blend);
      return;
    case 'pieceLayer':
      target.setPieceLayer(call.id, call.setting);
      return;
    case 'volume':
      target.setVolume(call.value);
      return;
    case 'tier':
      target.setQualityTier(call.value);
      return;
    case 'bias':
      target.setPreferenceBias(call.value);
  }
}

function applyCalls(target: ControlTarget, calls: readonly ControlCall[]): void {
  for (const call of calls) applyCall(target, call);
}

/** What a settings restore knows: the chosen Mode and Soundscape, and the live overrides. */
interface RestoreContext {
  readonly mode: ModeId;
  readonly soundscape: ModePreset | null;
  readonly when: RestoreWhen;
  readonly settings: SettingsRepository;
  readonly overrides: EngineSnapshot['overrides'];
  readonly piece: EngineSnapshot['piece'] | null;
}

/** One control: its remembered settings value and/or its lost-engine value. */
interface ControlRow {
  readonly id: string;
  /** The calls that put the remembered settings back, or null to leave the engine alone. */
  remembered?(context: RestoreContext): readonly ControlCall[] | null;
  /** The calls that put a lost engine's snapshot back, or null when it does not carry it. */
  recovered?(snapshot: EngineSnapshot): readonly ControlCall[] | null;
}

function beatCalls(beat: BeatSetting): ControlCall[] {
  return [
    { kind: 'parameter', id: 'pulse.style', value: beat.style },
    { kind: 'parameter', id: 'pulse.tempo', value: beat.tempo },
    { kind: 'layer', id: 'pulse', value: beat.on ? beat.level : 0 },
  ];
}

function pieceCalls(
  piece: EngineSnapshot['piece'] | null,
  settings: SettingsRepository,
): ControlCall[] {
  if (!piece?.id) return [];
  const remembered = settings.load().pieceLayers[piece.id] ?? {};
  return piece.layers.flatMap((layer) => {
    const level = remembered[layer.id];
    return level !== undefined && level !== layer.level
      ? [{ kind: 'pieceLayer', id: layer.id, setting: { level } } as const]
      : [];
  });
}

/** The rows, in the order a lost engine is rebuilt: Mode first, then everything else. */
const CONTROLS: readonly ControlRow[] = [
  {
    id: 'mode',
    recovered: (snapshot) => [
      snapshot.preset
        ? { kind: 'mode', mode: snapshot.mode, preset: snapshot.preset }
        : { kind: 'mode', mode: snapshot.mode },
    ],
  },
  {
    id: 'macros',
    remembered(context) {
      if (context.when !== 'mode') return null;
      return Object.entries(rememberedMacros(context.settings.load(), context.mode)).map(
        ([id, value]) => {
          const hidden =
            (LISTENING_MACROS as readonly string[]).includes(id) &&
            !shows(context.soundscape, id as ListeningMacro);
          return { kind: 'macro', id: id as MacroId, value: hidden ? DESIGNED : value };
        },
      );
    },
    recovered: (snapshot) =>
      Object.entries(snapshot.macros).map(([id, value]) => ({
        kind: 'macro',
        id: id as MacroId,
        value,
      })),
  },
  {
    id: 'beat',
    remembered(context) {
      if (context.when !== 'mode' || !context.soundscape) return null;
      if (!shows(context.soundscape, 'beat')) return null;
      const beat = rememberedBeat(context.settings.load(), context.soundscape.id);
      return beat ? beatCalls(beat) : null;
    },
  },
  {
    id: 'colour',
    remembered(context) {
      const control = colourControlFor(context.soundscape);
      if (!control || !context.soundscape) return null;
      const saved = context.settings.load();
      const calls: ControlCall[] = [];
      const remembered = saved.colours[context.soundscape.id];
      if (
        remembered !== undefined &&
        context.overrides.parameters[control.parameter] === undefined
      ) {
        calls.push({
          kind: 'parameter',
          id: control.parameter,
          value: toParameter(control, remembered),
        });
      }
      if (control.depth) {
        const depth = saved.depths[context.soundscape.id];
        if (
          depth !== undefined &&
          context.overrides.parameters[control.depth.parameter] === undefined
        ) {
          calls.push({
            kind: 'parameter',
            id: control.depth.parameter,
            value: toParameter(control.depth, depth),
          });
        }
      }
      return calls.length > 0 ? calls : null;
    },
  },
  {
    id: 'overrides',
    recovered: (snapshot) => [
      ...Object.entries(snapshot.overrides.layerLevels).map(([id, value]) => ({
        kind: 'layer' as const,
        id: id as LayerId,
        value,
      })),
      ...Object.entries(snapshot.overrides.parameters).map(([id, value]) => ({
        kind: 'parameter' as const,
        id: id as ParameterId,
        value,
      })),
    ],
  },
  {
    id: 'volume',
    recovered: (snapshot) => [{ kind: 'volume', value: snapshot.volume }],
  },
  {
    id: 'pieceLayers',
    remembered: (context) => pieceCalls(context.piece, context.settings),
    recovered: (snapshot) =>
      snapshot.piece.layers.flatMap(({ id, level, muted }) =>
        level !== 1 || muted
          ? [{ kind: 'pieceLayer', id, setting: { level, muted } } as const]
          : [],
      ),
  },
  {
    id: 'nature',
    remembered: (context) => [
      {
        kind: 'nature',
        blend: shows(context.soundscape, 'nature')
          ? natureBlend({ ...context.settings.load().nature, on: true })
          : null,
      },
    ],
    recovered: (snapshot) => [{ kind: 'nature', blend: snapshot.nature.blend }],
  },
  {
    id: 'tier',
    recovered: (snapshot) => [{ kind: 'tier', value: snapshot.qualityTier }],
  },
  {
    id: 'bias',
    recovered: (snapshot) => [{ kind: 'bias', value: snapshot.preferenceBias }],
  },
];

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
  const snapshot = audio.getState().engine;
  const context: RestoreContext = {
    mode,
    soundscape,
    when,
    settings,
    overrides: snapshot?.overrides ?? { layerLevels: {}, parameters: {} },
    piece: snapshot?.piece ?? null,
  };
  for (const row of CONTROLS) {
    const calls = row.remembered?.(context);
    if (calls) applyCalls(audio, calls);
  }
}

/** Set a new engine to the snapshot's Mode, controls, overrides and sources. */
export function applyEngineSnapshot(engine: Engine, snapshot: EngineSnapshot): void {
  for (const row of CONTROLS) {
    const calls = row.recovered?.(snapshot);
    if (calls) applyCalls(engine, calls);
  }
}

/** The remembered piece-layer levels onto the piece now playing, if it has one. */
export function applyRememberedPieceLayers(
  audio: Pick<EngineHost, 'getState' | 'setPieceLayer'>,
  settings: SettingsRepository,
): void {
  for (const call of pieceCalls(audio.getState().engine?.piece ?? null, settings)) {
    if (call.kind === 'pieceLayer') audio.setPieceLayer(call.id, call.setting);
  }
}
