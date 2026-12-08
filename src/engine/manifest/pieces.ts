/**
 * Imported aura-studio pieces (ADR 0027, manifest-player ticket 05): one folder each in
 * `pieces/<id>/`, written by `npm run import-piece`, never by hand. Each holds the approved
 * manifest, the catalogue entries it plays (with frame counts at its rate) and `files.json`: the
 * encoded recordings (gitignored, uploaded on deploy, ticket 11), their hashes, and the credits
 * their licences ask for. Draft imports (`--draft`: previews not yet swapped for originals) play
 * in development only.
 *
 * A folder is validated through `piece-package.ts`. A package that doesn't hang together is
 * withheld, with its reasons, rather than thrown at module load: one bad piece leaves its
 * Soundscape out instead of silencing the app.
 */
import type { Piece } from './player.ts';
import { loadPiecePackage } from './piece-package.ts';

export interface ImportedPiece extends Piece {
  readonly draft: boolean;
  readonly credits: readonly string[];
  readonly bytes: number;
}

/** What this build plays, what it withholds, and why. */
export interface PieceRegistry {
  readonly pieces: ReadonlyMap<string, ImportedPiece>;
  /** Drafts in a production build, and packages that failed validation. */
  readonly withheld: ReadonlySet<string>;
  /** One entry per withheld package that was invalid (a draft is not a problem). */
  readonly problems: ReadonlyMap<string, readonly string[]>;
}

const DATA = import.meta.glob<unknown>('./pieces/*/*.json', { eager: true, import: 'default' });

/** Read every package in `data`, keeping the valid ones and naming what is wrong with the rest. */
export function readPieceRegistry(
  data: Readonly<Record<string, unknown>> = DATA,
  includeDrafts: boolean = import.meta.env.DEV,
): PieceRegistry {
  const byFolder = new Map<string, Record<string, unknown>>();
  for (const [path, value] of Object.entries(data)) {
    const match = /pieces\/([^/]+)\/([^/]+)\.json$/.exec(path);
    if (!match) continue;
    const [, folder, name] = match as unknown as [string, string, string];
    byFolder.set(folder, { ...byFolder.get(folder), [name]: value });
  }
  const pieces = new Map<string, ImportedPiece>();
  const withheld = new Set<string>();
  const problems = new Map<string, readonly string[]>();
  for (const [folder, parts] of byFolder) {
    const missing = ['manifest', 'catalogue', 'files'].filter((name) => parts[name] === undefined);
    if (missing.length > 0) {
      problems.set(folder, [`needs ${missing.join(', ')}.json`]);
      withheld.add(folder);
      continue;
    }
    const loaded = loadPiecePackage(folder, {
      manifest: parts.manifest,
      catalogue: parts.catalogue,
      files: parts.files,
    });
    if (!loaded.piece) {
      problems.set(folder, loaded.problems);
      withheld.add(folder);
      continue;
    }
    if (loaded.piece.draft && !includeDrafts) {
      withheld.add(folder);
      continue;
    }
    const { manifest, catalogue, recordings, files, calibrationDb, draft, credits, bytes } =
      loaded.piece;
    pieces.set(folder, {
      id: manifest.id,
      manifest,
      catalogue,
      recordings,
      files,
      calibrationDb,
      draft,
      credits,
      bytes,
    });
  }
  return { pieces, withheld, problems };
}

/** Every piece this build plays. */
export const PIECE_REGISTRY: PieceRegistry = readPieceRegistry();
export const PIECES: ReadonlyMap<string, ImportedPiece> = PIECE_REGISTRY.pieces;
/** Draft pieces this build leaves out, and packages that failed validation. */
export const WITHHELD_PIECES: ReadonlySet<string> = PIECE_REGISTRY.withheld;
/** The reasons each withheld package was left out (drafts have none). */
export const PIECE_PROBLEMS: ReadonlyMap<string, readonly string[]> = PIECE_REGISTRY.problems;

/** The playable pieces for a given set of package files (tests pass their own). */
export function importedPieces(
  data: Readonly<Record<string, unknown>> = DATA,
  includeDrafts: boolean = import.meta.env.DEV,
): ReadonlyMap<string, ImportedPiece> {
  return readPieceRegistry(data, includeDrafts).pieces;
}
