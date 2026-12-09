/**
 * The recorded-chunk layout shared by pieces and beds (architecture review, candidate 4): the
 * encoder-delay predicate, the core offset, the slice shift and the frame checks. A bed's
 * decoder-delay branch used to be untested; these were its only implementation.
 */
import { describe, expect, it } from 'vitest';
import {
  chunkProblems,
  chunkShiftFrames,
  coreOffsetSeconds,
  delayedFrames,
  type RecordedChunk,
} from './chunk.ts';

const RATE = 48_000;
const DELAY = 576;

function chunk(overrides: Partial<RecordedChunk> = {}): RecordedChunk {
  return {
    url: 'pieces/test/take-000.mp3',
    start_frame: 0,
    end_frame: RATE,
    core_start_frame: 100,
    core_end_frame: RATE - 100,
    bytes: 100,
    sha256: 'a'.repeat(64),
    ...overrides,
  };
}

function buffer(length: number): AudioBuffer {
  return new AudioBuffer({ length, numberOfChannels: 1, sampleRate: RATE });
}

describe('a recorded chunk', () => {
  it('detects the encoder delay a decoder left in, and skips exactly it', () => {
    expect(delayedFrames(chunk(), buffer(RATE + DELAY), RATE, DELAY)).toBe(DELAY);
    expect(delayedFrames(chunk(), buffer(RATE), RATE, DELAY)).toBe(0);
    // A chunk shorter than its core is caught by the frame checks, not the decoder.
    expect(delayedFrames(chunk(), buffer(RATE), RATE, 0)).toBe(0);
  });

  it('puts the core and a slice where the recorded frames are', () => {
    expect(coreOffsetSeconds(chunk(), buffer(RATE + DELAY), RATE, DELAY)).toBeCloseTo(
      (100 + DELAY) / RATE,
    );
    expect(chunkShiftFrames(1000, chunk(), buffer(RATE + DELAY), RATE, DELAY)).toBe(1000 + DELAY);
    expect(chunkShiftFrames(1000, chunk(), buffer(RATE), RATE, 0)).toBe(1000);
  });

  it('names a bad frame range, core or file field', () => {
    expect(chunkProblems(chunk(), 'at')).toEqual([]);
    expect(chunkProblems(chunk({ core_end_frame: RATE + 1 }), 'at')).toContain(
      'at: the core is outside the chunk',
    );
    expect(chunkProblems(chunk({ end_frame: 0 }), 'at')).toContain(
      'at is not a frame range (start ≥ 0, end > start)',
    );
    expect(chunkProblems(chunk({ bytes: -1, sha256: 'nope' }), 'at')).toEqual([
      'at.bytes is not a byte count',
      'at.sha256 is not a hex digest',
    ]);
    expect(chunkProblems({}, 'at')).toEqual(['at.url is missing']);
  });
});
