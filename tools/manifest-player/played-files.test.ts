/**
 * The played-files discovery (ADR 0032): the build and the uploader find a designed piece's audio
 * through its recipe, never through a compiled `.aura.json`.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allPlayedFiles,
  bedFiles,
  designedPieceFiles,
  designedPieceIds,
  naturePieceFiles,
} from './played-files.ts';

describe('played files', () => {
  it('finds designed pieces through their recipes', () => {
    const ids = designedPieceIds();
    assert.ok(ids.includes('warm-chords-birdsong-endless'), 'Warm Chords and Birdsong');
    assert.ok(ids.includes('conveyor-garland-endless'), 'Deep Pings');
    const files = designedPieceFiles();
    assert.ok(files.length > 0, 'the designed pieces list audio');
    for (const file of files) {
      assert.match(file.url, /^pieces\//);
      assert.match(file.sha256, /^[0-9a-f]{64}$/);
      assert.ok(file.bytes > 0);
    }
  });

  it('finds Nature’s pieces and the rendered beds', () => {
    assert.ok(naturePieceFiles().length > 0, 'Nature sources');
    assert.ok(bedFiles().length > 0, 'rendered beds');
    assert.ok(allPlayedFiles().length >= designedPieceFiles().length);
  });

  it('names no compiled Soundscape file', () => {
    assert.ok(!allPlayedFiles().some((file) => file.url.includes('.aura.json')));
  });
});
