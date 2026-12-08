/**
 * The piece package (architecture review, candidate 4): the format `npm run import-piece` writes,
 * validated in one place. The app's loader, the uploader and the tests all come through here;
 * a package that disagrees with the contract is reported, never cast into a `Piece`.
 */
import type { CatalogueAsset, Manifest } from './plan.ts';

/** One recording of a piece as the import encodes it (ticket 05, ticket 12). */
export interface PieceRecording {
  readonly asset: string;
  /** The stretch of the asset it holds, frames at the manifest's rate. */
  readonly start_frame: number;
  readonly end_frame: number;
  /**
   * The MP3 encoder's and decoder's delay, frames at the manifest's rate: a decoder that ignores
   * the gapless header (Chrome's) puts this much before each chunk. Absent: none.
   */
  readonly encoder_delay_frames?: number;
  /** A sequential take's RMS as the Python engine measures it (one gain for the whole take). */
  readonly take_rms?: number;
  readonly chunks: readonly PieceChunk[];
}

/**
 * One encoded chunk: frames `start_frame` to `end_frame` of its asset, of which the core,
 * `core_start_frame` to `core_end_frame`, is what it contributes; the rest is overlap with its
 * neighbours, where joins are made away from the edges an encoder blurs.
 */
export interface PieceChunk {
  /** Relative to the app's base URL, e.g. `pieces/<id>/<asset>-<n>-<hash8>.mp3`. */
  readonly url: string;
  readonly start_frame: number;
  readonly end_frame: number;
  readonly core_start_frame: number;
  readonly core_end_frame: number;
  readonly bytes: number;
  readonly sha256: string;
}

/** An encoded file, for the precache and the upload. */
export interface PieceFile {
  readonly url: string;
  readonly bytes: number;
  readonly sha256: string;
}

/** `files.json`, as the import writes it. */
export interface PieceFiles {
  readonly piece: string;
  readonly draft: boolean;
  readonly bytes: number;
  /** The Python player's loudness calibration, dB (`stream.calibrate`). */
  readonly calibration_db: number;
  readonly recordings: readonly PieceRecording[];
  readonly files: readonly PieceFile[];
  /** One line per recording whose licence asks for attribution. */
  readonly credits: readonly string[];
}

/** A package's three data files, as read from `pieces/<id>/`. */
export interface PiecePackageParts {
  readonly manifest: unknown;
  readonly catalogue: unknown;
  readonly files: unknown;
}

/** A package that passed every check, ready to become a `Piece`. */
export interface LoadedPiece {
  readonly id: string;
  readonly manifest: Manifest;
  readonly catalogue: readonly CatalogueAsset[];
  readonly recordings: readonly PieceRecording[];
  readonly files: readonly PieceFile[];
  readonly calibrationDb: number;
  readonly draft: boolean;
  readonly credits: readonly string[];
  readonly bytes: number;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isString = (value: unknown): value is string => typeof value === 'string';
const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);
const isByteCount = (value: unknown): value is number => isInteger(value) && value >= 0;
const isSha256 = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);

function framesProblem(where: string, start: unknown, end: unknown): string | null {
  if (!isInteger(start) || !isInteger(end) || start < 0 || end <= start) {
    return `${where} is not a frame range (start ≥ 0, end > start)`;
  }
  return null;
}

/**
 * Every problem with a package read from `pieces/<folder>/`, in words for whoever made it; none
 * means it is complete and can be played.
 */
export function piecePackageProblems(folder: string, parts: PiecePackageParts): string[] {
  const problems: string[] = [];
  if (!isRecord(parts.manifest)) problems.push('manifest.json is not an object');
  if (!isRecord(parts.catalogue)) problems.push('catalogue.json is not an object');
  if (!isRecord(parts.files)) problems.push('files.json is not an object');
  if (problems.length > 0) return problems;

  const manifest = parts.manifest as Record<string, unknown>;
  const catalogue = parts.catalogue as Record<string, unknown>;
  const files = parts.files as Record<string, unknown>;

  if (manifest.id !== folder) problems.push(`manifest.id is ${String(manifest.id)}, not ${folder}`);
  if (!isInteger(manifest.seed)) problems.push('manifest.seed is not an integer');
  if (!isRecord(manifest.mix) || !isRecord(manifest.mix.output)) {
    problems.push('manifest.mix.output is missing');
  } else if (
    !isFiniteNumber(manifest.mix.output.sample_rate) ||
    manifest.mix.output.sample_rate <= 0
  ) {
    problems.push('manifest.mix.output.sample_rate is not a positive number');
  }
  if (!Array.isArray(manifest.layers)) problems.push('manifest.layers is not a list');
  if (
    !isRecord(manifest.duration) ||
    (manifest.duration.mode !== 'endless' && manifest.duration.mode !== 'fixed')
  ) {
    problems.push('manifest.duration.mode is not endless or fixed');
  }

  const assets = new Map<string, CatalogueAsset>();
  if (!Array.isArray(catalogue.assets)) problems.push('catalogue.assets is not a list');
  else {
    catalogue.assets.forEach((asset: unknown, index) => {
      if (!isRecord(asset) || !isString(asset.id)) {
        problems.push(`catalogue.assets[${index}].id is missing`);
        return;
      }
      if (!isFiniteNumber(asset.frames)) {
        problems.push(`catalogue asset ${asset.id} has no frame count`);
      }
      assets.set(asset.id, asset as unknown as CatalogueAsset);
    });
  }

  if (files.piece !== folder) problems.push(`files.piece is ${String(files.piece)}, not ${folder}`);
  if (typeof files.draft !== 'boolean') problems.push('files.draft is not a boolean');
  if (!isByteCount(files.bytes)) problems.push('files.bytes is not a byte count');
  if (!isFiniteNumber(files.calibration_db)) problems.push('files.calibration_db is not a number');
  if (!Array.isArray(files.credits) || !files.credits.every(isString)) {
    problems.push('files.credits is not a list of lines');
  }

  const fileUrls = new Set<string>();
  if (!Array.isArray(files.files)) problems.push('files.files is not a list');
  else {
    files.files.forEach((file: unknown, index) => {
      if (!isRecord(file) || !isString(file.url)) {
        problems.push(`files.files[${index}].url is missing`);
        return;
      }
      if (!isByteCount(file.bytes)) problems.push(`${file.url}: bytes is not a byte count`);
      if (!isSha256(file.sha256)) problems.push(`${file.url}: sha256 is not a hex digest`);
      if (fileUrls.has(file.url)) problems.push(`${file.url}: listed twice`);
      fileUrls.add(file.url);
    });
  }

  if (!Array.isArray(files.recordings)) problems.push('files.recordings is not a list');
  else {
    files.recordings.forEach((recording: unknown, index) => {
      const where = `files.recordings[${index}]`;
      if (!isRecord(recording) || !isString(recording.asset)) {
        problems.push(`${where}.asset is missing`);
        return;
      }
      if (!assets.has(recording.asset)) {
        problems.push(`${where}.asset ${recording.asset} is not in the catalogue`);
      }
      const range = framesProblem(where, recording.start_frame, recording.end_frame);
      if (range) problems.push(range);
      if (
        recording.encoder_delay_frames !== undefined &&
        !isByteCount(recording.encoder_delay_frames)
      ) {
        problems.push(`${where}.encoder_delay_frames is not a frame count`);
      }
      if (
        recording.take_rms !== undefined &&
        (!isFiniteNumber(recording.take_rms) || recording.take_rms <= 0)
      ) {
        problems.push(`${where}.take_rms is not a positive number`);
      }
      if (!Array.isArray(recording.chunks) || recording.chunks.length === 0) {
        problems.push(`${where}.chunks is empty`);
        return;
      }
      recording.chunks.forEach((chunk: unknown, chunkIndex) => {
        const at = `${where}.chunks[${chunkIndex}]`;
        if (!isRecord(chunk) || !isString(chunk.url)) {
          problems.push(`${at}.url is missing`);
          return;
        }
        if (!chunk.url.startsWith(`pieces/${folder}/`)) {
          problems.push(`${at}.url ${chunk.url} is outside pieces/${folder}/`);
        }
        if (!fileUrls.has(chunk.url)) problems.push(`${at}.url ${chunk.url} is not in files.files`);
        if (!isByteCount(chunk.bytes)) problems.push(`${at}.bytes is not a byte count`);
        if (!isSha256(chunk.sha256)) problems.push(`${at}.sha256 is not a hex digest`);
        const outer = framesProblem(at, chunk.start_frame, chunk.end_frame);
        if (outer) problems.push(outer);
        const inner = framesProblem(at, chunk.core_start_frame, chunk.core_end_frame);
        if (inner) problems.push(inner);
        if (
          !outer &&
          !inner &&
          isInteger(chunk.start_frame) &&
          isInteger(chunk.core_start_frame) &&
          isInteger(chunk.core_end_frame) &&
          isInteger(chunk.end_frame) &&
          (chunk.core_start_frame < chunk.start_frame || chunk.core_end_frame > chunk.end_frame)
        ) {
          problems.push(`${at}: the core is outside the chunk`);
        }
      });
    });
  }
  return problems;
}

/** A package that passed every check, or the reasons it did not. */
export function loadPiecePackage(
  folder: string,
  parts: PiecePackageParts,
): { piece: LoadedPiece | null; problems: readonly string[] } {
  const problems = piecePackageProblems(folder, parts);
  if (problems.length > 0) return { piece: null, problems };
  const files = parts.files as PieceFiles;
  const manifest = parts.manifest as Manifest;
  const catalogue = (parts.catalogue as { assets: CatalogueAsset[] }).assets;
  return {
    piece: {
      id: manifest.id,
      manifest,
      catalogue,
      recordings: files.recordings,
      files: files.files,
      calibrationDb: files.calibration_db,
      draft: files.draft,
      credits: files.credits,
      bytes: files.bytes,
    },
    problems: [],
  };
}
