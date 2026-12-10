/**
 * The engine's public surface (architecture review, barrel narrowing): a deliberate snapshot,
 * grouped by what a caller is doing. Widening the barrel — or leaking a test-only internal back
 * into it — is meant to show up here as a test change, not as an unnoticed export.
 */
import { describe, expect, it } from 'vitest';
import type {
  BeatSampleBank,
  BeatSampleSet,
  NatureRecordings,
  NoiseBed,
  NoiseBedBank,
  Piece,
  PieceBank,
  PieceFetch,
  RecordedBank,
  RecordedSet,
  RecordingFetch,
} from './asset-manifests.ts';
import * as assets from './asset-manifests.ts';
import * as engine from './index.ts';
import type {
  ChordShape,
  ChordTone,
  ColourAxis,
  Engine,
  EngineOptions,
  EngineSnapshot,
  LayerId,
  MacroId,
  MacroValues,
  ModeDefinition,
  ModeId,
  ModePreset,
  NatureBlend,
  NatureScene,
  NatureSourceId,
  NatureWeights,
  OutputLevel,
  Overrides,
  ParameterId,
  PerDimension,
  PieceLayerSetting,
  PieceLayerState,
  PieceState,
  PreferenceBias,
  PreferenceDimension,
  PulseStyle,
  QualityTier,
  Range,
  RecordedLane,
  SceneDefinition,
  SettledSoundscape,
  Soundscape,
  SoundscapeControl,
  SoundscapeInput,
  SoundscapeKind,
  TextureSource,
  VariationRange,
} from './index.ts';

/** Every stable type name: a missing export fails the build here, before any caller does. */
type PublicTypes = [
  Engine,
  EngineOptions,
  EngineSnapshot,
  Overrides,
  OutputLevel,
  LayerId,
  ParameterId,
  MacroId,
  MacroValues,
  PreferenceBias,
  PreferenceDimension,
  TextureSource,
  PerDimension,
  QualityTier,
  ModeId,
  ModeDefinition,
  ModePreset,
  SceneDefinition,
  SoundscapeControl,
  SoundscapeKind,
  ColourAxis,
  SettledSoundscape,
  Soundscape,
  SoundscapeInput,
  ChordShape,
  ChordTone,
  VariationRange,
  NatureBlend,
  NatureScene,
  NatureSourceId,
  NatureWeights,
  PulseStyle,
  Range,
  RecordedLane,
  PieceLayerSetting,
  PieceLayerState,
  PieceState,
  BeatSampleBank,
  BeatSampleSet,
  RecordedBank,
  RecordedSet,
  NoiseBed,
  NoiseBedBank,
  Piece,
  PieceBank,
  PieceFetch,
  NatureRecordings,
  RecordingFetch,
];
const publicTypes: PublicTypes | null = null;

/** Stable engine and vocabulary values the app, personalisation and tests rely on. */
const ENGINE = ['createEngine', 'createRandomSource', 'loadEngineWorklets'];
const LAYERS = ['LAYER_IDS', 'LAYER_LEVEL', 'PARAMETERS'];
const MACROS = [
  'MACRO',
  'MACRO_IDS',
  'NEUTRAL_PREFERENCE',
  'EXPLORATION_FLOOR',
  'PREFERENCE_DIMENSIONS',
  'TEXTURE_SOURCES',
  'TEXTURE_WEIGHT',
];
const MODES = ['MODE_IDS', 'MOVED_PRESETS', 'isRetiredMode', 'withMovedPreset'];
const SOUNDSCAPES = [
  'FLAGSHIP_PRESETS',
  'MODE_DEFINITIONS',
  'PRESETS',
  'SOUNDSCAPES',
  'SOUNDSCAPE_CONTROLS',
  'controlsForKind',
  'kindOf',
  'settlePreset',
  'NEUTRAL_SOUNDSCAPE',
  'SOUNDSCAPE_BOUNDS',
];
const NATURE = [
  'AVAILABLE_NATURE_SOURCES',
  'DEFAULT_NATURE_LEVEL',
  'NATURE_GRID',
  'NATURE_SOURCES',
  'natureWeights',
];
const PULSE = ['PULSE_STYLES', 'pulseTempoRange'];
const AUDIO = [
  'MASTER_GAIN_DB',
  'OUTPUT_METER_FRAMES',
  'FADE_IN_SECONDS',
  'FADE_OUT_SECONDS',
  'QUALITY_LIMITS',
  'QUALITY_TIERS',
  'loudnessRange',
  'NO_REPEAT_WINDOW',
  'SEQUENCE_CROSSFADE_SECONDS',
];

/** What a loader reads: beats, recorded sets, pieces, beds and Nature's recordings. */
const ASSET_VALUES = [
  'BEAT_SAMPLE_SETS',
  'createBeatBank',
  'NOISE_BEDS',
  'noiseBedFor',
  'PIECES',
  'RECORDED_SETS',
  'natureRecordings',
];

describe('the engine public surface', () => {
  it('exports exactly the stable values, grouped as the surface is meant to be read', () => {
    expect(Object.keys(engine).sort()).toEqual(
      [
        ...ENGINE,
        ...LAYERS,
        ...MACROS,
        ...MODES,
        ...SOUNDSCAPES,
        ...NATURE,
        ...PULSE,
        ...AUDIO,
        ...ASSET_VALUES,
      ].sort(),
    );
  });

  it('keeps the recorded-asset manifests on their own named seam', () => {
    expect(Object.keys(assets).sort()).toEqual([...ASSET_VALUES].sort());
  });

  it('pins the stable type names at compile time', () => {
    expect(publicTypes).toBeNull();
  });

  it('does not leak test-only engine internals through the barrel', () => {
    for (const internal of [
      'Manifest',
      'CatalogueAsset',
      'PieceChunk',
      'PieceFile',
      'PieceRecording',
      'BedChunk',
      'BedFiles',
      'ENGINE_DECISIONS_VERSION',
      'PIECE_START_RANGE_S',
      'createNoiseBedPlayer',
    ]) {
      expect(engine, internal).not.toHaveProperty(internal);
    }
  });
});
