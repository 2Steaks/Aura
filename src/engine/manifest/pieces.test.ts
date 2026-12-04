/**
 * Imported pieces (ADR 0027, ticket 05): the registry reads what the import wrote, refuses a folder
 * that doesn't hang together, keeps drafts out of production, and an imported piece's data gives
 * exactly the decisions soundscape-skills exported for it (the plan fixtures).
 */
import { describe, expect, it } from 'vitest';
import plansIndex from './fixtures/plans.json';
import { importedPieces, PIECES } from './pieces.ts';
import { plan } from './plan.ts';

const fixtures = import.meta.glob<{ default: unknown }>('./fixtures/*.plan.json', { eager: true });

interface PythonPlan {
  readonly manifest_id: string;
  readonly revision: number;
  readonly seed: number;
  readonly window: { readonly from_s: number; readonly to_s: number };
}

/** The Python plan without what the port doesn't compute. */
function withoutRmsGain(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutRmsGain);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).flatMap(([k, v]) => (k === 'rms_gain' ? [] : [[k, withoutRmsGain(v)]])),
    );
  }
  return value;
}

const folder = (id: string, draft = false) => ({
  [`./pieces/${id}/manifest.json`]: { id },
  [`./pieces/${id}/catalogue.json`]: { assets: [] },
  [`./pieces/${id}/files.json`]: {
    piece: id,
    draft,
    bytes: 0,
    calibration_db: 1.5,
    files: [],
    credits: [],
  },
});

describe('imported pieces', () => {
  it('reads a folder, and keeps drafts to development', () => {
    const data = { ...folder('a'), ...folder('b', true) };
    expect([...importedPieces(data, true).keys()]).toEqual(['a', 'b']);
    expect([...importedPieces(data, false).keys()]).toEqual(['a']);
    expect(importedPieces(data, true).get('a')?.calibrationDb).toBe(1.5);
  });

  it('refuses a folder whose parts name different pieces, or that misses one', () => {
    const data = folder('a');
    expect(() =>
      importedPieces({ ...data, './pieces/a/files.json': { piece: 'b', files: [] } }, true),
    ).toThrow(/name different pieces/);
    const partial = Object.fromEntries(
      Object.entries(data).filter(([path]) => !path.endsWith('files.json')),
    );
    expect(() => importedPieces(partial, true)).toThrow(/needs manifest.json/);
  });

  it('decides exactly as soundscape-skills exported, from the imported data', () => {
    let compared = 0;
    for (const name of plansIndex.plans) {
      const python = fixtures[`./fixtures/${name}`]?.default as PythonPlan;
      const piece = PIECES.get(python.manifest_id);
      if (!piece || piece.manifest.provenance.revision !== python.revision) continue;
      const ported = plan(
        piece.manifest,
        piece.catalogue,
        python.window.from_s,
        python.window.to_s,
        {
          seed: python.seed,
        },
      );
      expect(ported).toEqual(withoutRmsGain(python));
      compared += 1;
    }
    expect(compared, 'no imported piece has plan fixtures at its revision').toBeGreaterThan(0);
  });
});
