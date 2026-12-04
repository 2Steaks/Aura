/**
 * Loading a piece's recordings (ADR 0027): as with the recorded sets, the engine never fetches
 * (architecture §2), so the composition root fetches the playing piece's files (`files.json`,
 * uploaded on deploy, ticket 11), decodes them on the live context and hands them to the engine.
 * Only the playing piece's recordings are held: decoded audio is large (manifest-player ticket
 * 12), so choosing another piece lets the last one's go. Until they land the piece is silent and
 * the rest of the Soundscape plays.
 */
import type { PieceBank, PieceFile } from '../engine/index.ts';

export interface PieceLoader {
  /** Load `files` (null: none) and hand them over; a newer call supersedes an older one. */
  load(id: string | null, files: readonly PieceFile[]): void;
}

export function createPieceLoader(
  context: BaseAudioContext,
  hand: (bank: PieceBank) => void,
  base: string = import.meta.env.BASE_URL,
): PieceLoader {
  let current: string | null = null;
  const decode = async ({ url }: PieceFile): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(`${base}${url}`);
      if (!response.ok) return null;
      return await context.decodeAudioData(await response.arrayBuffer());
    } catch {
      return null;
    }
  };
  return {
    load(id, files) {
      if (id === current) return;
      current = id;
      hand(new Map());
      if (id === null) return;
      void Promise.all(files.map(async (file) => [file.asset, await decode(file)] as const)).then(
        (decoded) => {
          if (current !== id) return;
          const bank = new Map(
            decoded.filter((each): each is [string, AudioBuffer] => each[1] !== null),
          );
          if (bank.size < files.length) {
            console.warn(`AURA: ${files.length - bank.size} recordings of ${id} didn't load.`);
          }
          hand(bank);
        },
      );
    },
  };
}
