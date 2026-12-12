/**
 * Nature's recorded sources (ADR 0029): a source plays the imported aura-studio piece named
 * `nature-<source>` in place of its synthesis. Importing the piece is the switch; a draft plays in
 * development only, as every draft piece does (`importedPieces`), so production keeps a source's
 * synthesis until its recording is signed off.
 */
import { importedPieces } from '../manifest/pieces.ts';
import type { Piece } from '../manifest/player.ts';
import { NATURE_SOURCES, type NatureSourceId } from './grid.ts';

export type NatureRecordings = Readonly<Partial<Record<NatureSourceId, Piece>>>;

/**
 * Each recorded source's level, dB, on top of its piece's own calibration: what puts it, soloed at
 * full weight and level in Relax (where Nature plays), at the shared nature loudness
 * (`nature.test.ts` says what a new one needs).
 */
export const NATURE_RECORDING_GAIN_DB: Readonly<Partial<Record<NatureSourceId, number>>> = {
  rain: -1,
  brook: -2.8,
  leaves: -3.3,
  birds: -1.8,
  crickets: -1.8,
  bonfire: -2.2,
  waves: -3.6,
};

/** The piece a source plays, by its id. */
export const naturePieceId = (source: NatureSourceId) => `nature-${source}`;

/** Each source's imported piece, where it has one. */
export function natureRecordings(
  pieces: ReadonlyMap<string, Piece> = importedPieces(),
): NatureRecordings {
  const out: Partial<Record<NatureSourceId, Piece>> = {};
  for (const source of NATURE_SOURCES) {
    const piece = pieces.get(naturePieceId(source));
    if (piece) out[source] = { ...piece, gainDb: NATURE_RECORDING_GAIN_DB[source] ?? 0 };
  }
  return out;
}
