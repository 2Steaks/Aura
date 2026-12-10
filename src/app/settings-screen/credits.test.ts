/** Credits (ADR 0026): every CC BY set is credited, by its own line; a set without one fails here. */
import { describe, expect, it } from 'vitest';
import { RECORDED_SETS } from '../../engine/asset-manifests.ts';
import { COURTESY_CREDITS, creditLines } from './credits.ts';

describe('credits', () => {
  it('names every shipped CC BY set by its own credit line', () => {
    for (const [id, set] of Object.entries(RECORDED_SETS)) {
      if (!set.licence.startsWith('CC-BY')) continue;
      expect(set.credit, `${id} is ${set.licence}: give it a credit`).toBeTruthy();
      expect(creditLines()).toContain(set.credit);
    }
  });

  it('lists a CC BY set beside the courtesy credits, and nothing for CC0 or own recordings', () => {
    const lines = creditLines(
      {
        whales: { kind: 'phrases', files: [], licence: 'CC-BY-4.0', credit: 'Whales, by someone' },
        pops: { kind: 'one-shots', files: [], licence: 'CC0-1.0', credit: 'not needed' },
        mine: { kind: 'bed', files: [], licence: 'own-recording' },
      },
      [],
      {},
    );
    expect(lines).toEqual(['Whales, by someone', ...COURTESY_CREDITS]);
  });

  it('credits the recordings of a piece a Soundscape plays, and no other piece', () => {
    const piece = (credits: string[]) => ({
      id: 'p',
      manifest: {} as never,
      catalogue: [],
      credits,
    });
    expect(creditLines({}, [{ piece: piece(['Rain, by someone (CC BY).']) }, {}], {})).toEqual([
      'Rain, by someone (CC BY).',
      ...COURTESY_CREDITS,
    ]);
  });

  it('credits the recordings of each recorded Nature source (ADR 0029)', () => {
    const piece = (credits: string[]) => ({
      id: 'nature-brook',
      manifest: {} as never,
      catalogue: [],
      credits,
    });
    expect(creditLines({}, [], { brook: piece(['A creek, by someone (CC BY).']) })).toEqual([
      'A creek, by someone (CC BY).',
      ...COURTESY_CREDITS,
    ]);
  });
});
