/**
 * The rendered noise bed's metadata (architecture review, candidate 4): `bed.json` was trusted
 * by a cast; it now goes through the same recorded-chunk checks a piece package does.
 */
import { describe, expect, it } from 'vitest';
import { noiseBeds, type NoiseBed } from './beds.ts';

const RATE = 48_000;

function bed(overrides: Partial<NoiseBed> = {}): NoiseBed {
  return {
    preset: 'test',
    seed: 1,
    seconds: 2,
    sample_rate: RATE,
    encoder_delay_frames: 1105,
    chunks: [
      {
        url: 'beds/test/bed-000.mp3',
        start_frame: 0,
        end_frame: RATE,
        core_start_frame: 0,
        core_end_frame: RATE,
        bytes: 100,
        sha256: 'a'.repeat(64),
      },
    ],
    ...overrides,
  };
}

describe('the bed metadata', () => {
  it('is read by Preset id once it agrees with the contract', () => {
    const beds = noiseBeds({ './test/bed.json': bed() });
    expect([...beds.keys()]).toEqual(['test']);
    expect(beds.get('test')?.chunks[0]?.core_end_frame).toBe(RATE);
  });

  it('is refused when its folder, delay or chunks disagree', () => {
    expect(() => noiseBeds({ './test/bed.json': bed({ preset: 'other' }) })).toThrow(
      'bed.json names other',
    );
    expect(() => noiseBeds({ './test/bed.json': bed({ encoder_delay_frames: -1 }) })).toThrow(
      'encoder_delay_frames is not a frame count',
    );
    const chunks = bed().chunks.map((chunk) => ({ ...chunk, core_end_frame: RATE + 1 }));
    expect(() => noiseBeds({ './test/bed.json': bed({ chunks }) })).toThrow(
      'chunks[0]: the core is outside the chunk',
    );
  });
});
