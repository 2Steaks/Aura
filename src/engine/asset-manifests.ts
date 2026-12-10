/**
 * The recorded-asset manifests (architecture review, barrel narrowing): what the app's loaders
 * read to install beats, recorded sets, pieces and noise beds, and what Settings credits. Kept
 * off the engine's stable public surface, in one named seam, so a loader does not reach into
 * the engine barrel for data.
 */
export {
  BEAT_SAMPLE_SETS,
  createBeatBank,
  type BeatSampleBank,
  type BeatSampleSet,
} from './pulse/beat-bank.ts';
export { RECORDED_SETS, type RecordedBank, type RecordedSet } from './recorded/recorded-bus.ts';
export { NOISE_BEDS, noiseBedFor, type NoiseBed } from './beds/beds.ts';
export type { NoiseBedBank } from './beds/player.ts';
export { PIECES, type ImportedPiece } from './manifest/pieces.ts';
export { type Piece, type PieceBank, type PieceFetch } from './manifest/player.ts';
export { type RecordingFetch } from './recorded/chunk.ts';
export { natureRecordings, type NatureRecordings } from './nature/recordings.ts';
