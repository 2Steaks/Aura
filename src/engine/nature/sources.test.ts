/**
 * One catalogue for the Nature sources (architecture review): every source on offer is defined
 * exactly once, a recording wins over its synthesis, and a source with neither is left out
 * rather than built silently.
 */
import { describe, expect, it } from 'vitest';
import { PIECE } from '../manifest/test-piece.ts';
import { importedPieces } from '../manifest/pieces.ts';
import { AVAILABLE_NATURE_SOURCES, NATURE_SOURCES } from './grid.ts';
import { naturePieceId, natureRecordings } from './recordings.ts';
import { natureSources, SYNTHESISED_NATURE_SOURCES } from './sources.ts';

describe('the Nature source catalogue', () => {
  it('defines every source on offer with one recording or one synthesis', () => {
    // No drafts: this is what production plays.
    const shipped = importedPieces(undefined, false);
    const catalogue = natureSources(natureRecordings(shipped));
    expect([...catalogue.keys()].sort()).toEqual([...AVAILABLE_NATURE_SOURCES].sort());
    for (const id of AVAILABLE_NATURE_SOURCES) {
      const definition = catalogue.get(id);
      expect(definition, `${id} has no definition`).toBeDefined();
      if (definition?.kind === 'recorded') {
        expect(definition.piece.id).toBe(naturePieceId(id));
      } else {
        expect(SYNTHESISED_NATURE_SOURCES.has(id), `${id} has no synthesis`).toBe(true);
      }
    }
  });

  it('keeps grid order, so a source is built in the same place however it plays', () => {
    const catalogue = natureSources({ rain: PIECE });
    expect([...catalogue.keys()]).toEqual(NATURE_SOURCES.filter((id) => catalogue.has(id)));
  });

  it('plays the recording where a source has one, even where it could synthesise', () => {
    const catalogue = natureSources({ wind: PIECE });
    expect(catalogue.get('wind')).toEqual({ id: 'wind', kind: 'recorded', piece: PIECE });
  });

  it('leaves out a source with neither a recording nor a synthesis', () => {
    // Rain is recorded only (its synthesis was deleted when the piece shipped).
    const catalogue = natureSources({});
    expect(catalogue.has('rain')).toBe(false);
    expect(catalogue.has('birds')).toBe(false);
    // Wind still has its synthesis.
    expect(catalogue.get('wind')?.kind).toBe('synthesised');
  });
});
