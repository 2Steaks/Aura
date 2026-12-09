/**
 * The audio engine's public surface (architecture §2): the only file other modules import.
 * A pure re-export; the facade is implemented in `engine.ts`.
 */
export {
  createEngine,
  type Engine,
  type EngineOptions,
  type EngineSnapshot,
  type Overrides,
} from './engine.ts';
export { MASTER_GAIN_DB, OUTPUT_METER_FRAMES, type OutputLevel } from './master-bus.ts';
export { FADE_IN_SECONDS, FADE_OUT_SECONDS } from './fade-envelope.ts';
export {
  LAYER_IDS,
  PARAMETERS,
  type LayerId,
  type ParameterId,
  type ParameterTarget,
} from './layers/registry.ts';
export { LAYER_LEVEL, type ParameterDefinition, type ParameterUnit } from './params/parameter.ts';
export {
  MACRO,
  MACRO_IDS,
  EXPLORATION_FLOOR,
  NEUTRAL_PREFERENCE,
  PREFERENCE_DIMENSIONS,
  TEXTURE_SOURCES,
  TEXTURE_WEIGHT,
  type PerDimension,
  type TextureSource,
  type MacroId,
  type MacroValues,
  type PreferenceBias,
  type PreferenceDimension,
} from './macros/macros.ts';
export { QUALITY_LIMITS, QUALITY_TIERS, type QualityTier } from './quality.ts';
export {
  MODE_IDS,
  MOVED_PRESETS,
  isRetiredMode,
  withMovedPreset,
  type ModeId,
} from './modes/mode.ts';
export type { NatureScene } from './nature/grid.ts';
export {
  NO_REPEAT_WINDOW,
  RECORDED_SETS,
  SEQUENCE_CROSSFADE_SECONDS,
  type EventsLane,
  type RecordedBank,
  type RecordedLane,
  type RecordedSet,
  type SequenceLane,
} from './recorded/recorded-bus.ts';
export {
  PIECE_START_RANGE_S,
  type Piece,
  type PieceBank,
  type PieceFetch,
  type PieceLayerSetting,
  type PieceLayerState,
  type PieceState,
} from './manifest/player.ts';
export type { PieceChunk, PieceFile, PieceRecording } from './manifest/piece-package.ts';
export type { RecordedChunk, RecordingFetch } from './recorded/chunk.ts';
export { PIECES, type ImportedPiece } from './manifest/pieces.ts';
export {
  NOISE_BEDS,
  noiseBedFor,
  type BedChunk,
  type BedFiles,
  type NoiseBed,
} from './beds/beds.ts';
export {
  createNoiseBedPlayer,
  type BedFetch,
  type NoiseBedBank,
  type NoiseBedPlayer,
  type NoiseBedState,
} from './beds/player.ts';
export { ENGINE_DECISIONS_VERSION, type CatalogueAsset, type Manifest } from './manifest/plan.ts';
export type {
  MacroDefaults,
  ModeDefinition,
  ModePreset,
  SceneDefinition,
  SoundscapeControl,
  SoundscapeKind,
  ColourAxis,
} from './modes/mode-definition.ts';
export { SOUNDSCAPE_CONTROLS } from './modes/mode-definition.ts';
export {
  controlsForKind,
  kindOf,
  settlePreset,
  type SettledSoundscape,
} from './modes/soundscape-kind.ts';
export { FLAGSHIP_PRESETS, MODE_DEFINITIONS, PRESETS, SOUNDSCAPES } from './modes/catalogue.ts';
export { loudnessRange } from './modes/loudness.ts';
export type { ConductorScene } from './conductor/conductor.ts';
export { createRandomSource, type RandomSource } from './random/random-source.ts';
export type {
  ChordShape,
  ChordTone,
  Soundscape,
  SoundscapeInput,
  VariationRange,
} from './soundscape/soundscape.ts';
export { NEUTRAL_SOUNDSCAPE } from './soundscape/default-soundscape.ts';
export { SOUNDSCAPE_BOUNDS } from './soundscape/validate.ts';
export { loadEngineWorklets } from './noise/worklets.ts';
export { PULSE_STYLES, pulseTempoRange, type PulseStyle } from './layers/pulse.ts';
export {
  BEAT_SAMPLE_SETS,
  createBeatBank,
  type BeatSampleBank,
  type BeatSampleSet,
} from './pulse/beat-bank.ts';
export {
  AVAILABLE_NATURE_SOURCES,
  DEFAULT_NATURE_LEVEL,
  NATURE_GRID,
  NATURE_SOURCES,
  natureWeights,
  type NatureBlend,
  type NatureSourceId,
  type NatureWeights,
} from './nature/grid.ts';
export type { NatureState } from './nature/nature-bus.ts';
export { natureRecordings, type NatureRecordings } from './nature/recordings.ts';
export type { Range } from './range.ts';
