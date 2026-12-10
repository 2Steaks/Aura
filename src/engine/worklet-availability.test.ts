/**
 * The worklet availability contract (ADR 0008, architecture review): the three modules load
 * independently, and a source asks for its own module rather than one shared boolean.
 */
import { describe, expect, it } from 'vitest';
import { loadEngineWorklets } from './noise/worklets.ts';
import { workletAvailable, workletsOn } from './worklet-availability.ts';

describe('worklet availability', () => {
  it('loads all three modules and records each one', async () => {
    const context = new AudioContext();
    try {
      const availability = await loadEngineWorklets(context);
      expect(availability).toMatchObject({ noise: true, nature: true, reverb: true, all: true });
      expect(workletsOn(context)).toBe(availability);
      expect(workletAvailable(context, 'noise')).toBe(true);
      expect(workletAvailable(context, 'nature')).toBe(true);
      expect(workletAvailable(context, 'reverb')).toBe(true);
    } finally {
      await context.close();
    }
  });

  it('keeps the modules that loaded when one fails', async () => {
    let calls = 0;
    const context = {
      audioWorklet: {
        addModule: async () => {
          calls += 1;
          if (calls === 3) throw new Error('the nature module failed');
        },
      },
    } as unknown as BaseAudioContext;
    const availability = await loadEngineWorklets(context);
    expect(calls).toBe(3);
    expect(availability).toMatchObject({
      noise: true,
      reverb: true,
      nature: false,
      all: false,
    });
    expect(workletAvailable(context, 'noise')).toBe(true);
    expect(workletAvailable(context, 'reverb')).toBe(true);
    expect(workletAvailable(context, 'nature')).toBe(false);
  });
});
