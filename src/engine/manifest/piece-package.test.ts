/**
 * The piece package contract (architecture review, candidate 4): one validator for the files the
 * import writes. A package that disagrees is reported with its reasons; nothing is cast.
 */
import { describe, expect, it } from 'vitest';
import { loadPiecePackage, piecePackageProblems } from './piece-package.ts';

const SHA = 'a'.repeat(64);
const MANIFEST = {
  id: 'a',
  seed: 1,
  duration: { mode: 'endless', cycle_seconds: 60 },
  mix: { output: { sample_rate: 48_000 } },
  layers: [],
};
const ASSET = {
  id: 'take',
  tags: [],
  licence: { type: 'CC0' },
  technical: { duration_s: 10, sample_rate: 48_000 },
  frames: 480_000 as number | null,
};
const CHUNK = {
  url: 'pieces/a/take-000-aaaaaaaa.mp3',
  start_frame: 0,
  end_frame: 480_000,
  core_start_frame: 0,
  core_end_frame: 480_000,
  bytes: 100,
  sha256: SHA,
};
const FILES = {
  piece: 'a',
  draft: false,
  bytes: 100,
  calibration_db: 0,
  recordings: [
    {
      asset: 'take',
      start_frame: 0,
      end_frame: 480_000,
      chunks: [CHUNK],
    },
  ],
  files: [{ url: CHUNK.url, bytes: CHUNK.bytes, sha256: SHA }],
  credits: [],
};
const PACKAGE = {
  manifest: MANIFEST,
  catalogue: { assets: [ASSET] },
  files: FILES,
};

const problemsFor = (change: (each: typeof PACKAGE) => void): string[] => {
  const copy = structuredClone(PACKAGE);
  change(copy);
  return piecePackageProblems('a', copy);
};

const first = <T>(list: readonly T[]): T => {
  const [value] = list;
  if (value === undefined) throw new Error('expected an item');
  return value;
};

describe('a piece package', () => {
  it('loads a complete package', () => {
    const { piece, problems } = loadPiecePackage('a', PACKAGE);
    expect(problems).toEqual([]);
    expect(piece?.id).toBe('a');
    expect(piece?.recordings[0]?.chunks).toHaveLength(1);
  });

  it('names every disagreement with the folder and the contract', () => {
    expect(problemsFor((each) => (each.files.piece = 'b'))).toContain('files.piece is b, not a');
    expect(problemsFor((each) => (each.manifest.id = 'b'))).toContain('manifest.id is b, not a');
    expect(problemsFor((each) => (each.catalogue.assets = []))).toContain(
      'files.recordings[0].asset take is not in the catalogue',
    );
  });

  it('refuses a chunk without a file, a core outside it, or a bad hash', () => {
    expect(
      problemsFor((each) => {
        first(first(each.files.recordings).chunks).url = 'pieces/a/other.mp3';
      }),
    ).toContain('files.recordings[0].chunks[0].url pieces/a/other.mp3 is not in files.files');
    expect(
      problemsFor((each) => {
        first(first(each.files.recordings).chunks).core_end_frame = 480_001;
      }),
    ).toContain('files.recordings[0].chunks[0]: the core is outside the chunk');
    expect(problemsFor((each) => (first(each.files.files).sha256 = 'nope'))).toContain(
      `${CHUNK.url}: sha256 is not a hex digest`,
    );
  });

  it('refuses an asset with no frame count', () => {
    expect(problemsFor((each) => (first(each.catalogue.assets).frames = null))).toContain(
      'catalogue asset take has no frame count',
    );
  });
});
