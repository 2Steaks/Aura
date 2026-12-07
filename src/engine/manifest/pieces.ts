/**
 * The imported soundscape-skills pieces (ADR 0027, manifest-player ticket 05): one folder each in
 * `pieces/<id>/`, written by `npm run import-piece`, never by hand. Each holds the approved
 * manifest, the catalogue entries it plays (with frame counts at its rate) and `files.json`: the
 * encoded recordings (gitignored, uploaded on deploy, ticket 11), their hashes, and the credits
 * their licences ask for. Draft imports (`--draft`: previews not yet swapped for originals) play
 * in development only.
 */
import type { CatalogueAsset, Manifest } from './plan.ts';
import type { Piece, PieceFile, PieceRecording } from './player.ts';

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

export interface ImportedPiece extends Piece {
  readonly draft: boolean;
  readonly credits: readonly string[];
  readonly bytes: number;
}

const DATA = import.meta.glob<unknown>('./pieces/*/*.json', { eager: true, import: 'default' });

/** The pieces in `DATA`, by manifest id; drafts only when `includeDrafts`. */
export function importedPieces(
  data: Readonly<Record<string, unknown>> = DATA,
  includeDrafts: boolean = import.meta.env.DEV,
): ReadonlyMap<string, ImportedPiece> {
  const byFolder = new Map<string, Record<string, unknown>>();
  for (const [path, value] of Object.entries(data)) {
    const match = /pieces\/([^/]+)\/([^/]+)\.json$/.exec(path);
    if (!match) continue;
    const [, folder, name] = match as unknown as [string, string, string];
    byFolder.set(folder, { ...byFolder.get(folder), [name]: value });
  }
  const out = new Map<string, ImportedPiece>();
  for (const [folder, parts] of byFolder) {
    const manifest = parts['manifest'] as Manifest | undefined;
    const catalogue = parts['catalogue'] as { assets: CatalogueAsset[] } | undefined;
    const files = parts['files'] as PieceFiles | undefined;
    if (!manifest || !catalogue || !files) {
      throw new Error(`pieces/${folder}: needs manifest.json, catalogue.json and files.json`);
    }
    if (manifest.id !== folder || files.piece !== folder) {
      throw new Error(
        `pieces/${folder}: the folder, manifest and files.json name different pieces`,
      );
    }
    if (files.draft && !includeDrafts) continue;
    out.set(folder, {
      id: manifest.id,
      manifest,
      catalogue: catalogue.assets,
      recordings: files.recordings,
      files: files.files,
      calibrationDb: files.calibration_db,
      draft: files.draft,
      credits: files.credits,
      bytes: files.bytes,
    });
  }
  return out;
}

/** Every piece this build plays. */
export const PIECES: ReadonlyMap<string, ImportedPiece> = importedPieces();

/** Draft pieces this build leaves out (a production build): a Soundscape playing one is left out too. */
export const WITHHELD_PIECES: ReadonlySet<string> = new Set(
  [...importedPieces(DATA, true).keys()].filter((id) => !PIECES.has(id)),
);
