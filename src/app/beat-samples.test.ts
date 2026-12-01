/** Loading the beat's recorded hits in the app (ADR 0022): once per context, and never fatal. */
import { describe, expect, it, vi } from 'vitest';
import { BEAT_SAMPLE_SETS } from '../engine/index.ts';
import { loadBeatSamples } from './beat-samples.ts';

describe('loading the beat samples', () => {
  it('decodes every listed hit into a bank, once per context', async () => {
    const context = new AudioContext();
    try {
      const first = loadBeatSamples(context, BEAT_SAMPLE_SETS, '/');
      expect(loadBeatSamples(context, BEAT_SAMPLE_SETS, '/')).toBe(first);
      const bank = await first;
      expect(bank?.size).toBe(Object.keys(BEAT_SAMPLE_SETS).length);
    } finally {
      await context.close();
    }
  });

  it('leaves out a hit that fails to load, and gives null when none do', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const context = new AudioContext();
    try {
      const kick = BEAT_SAMPLE_SETS['kick-machine'];
      if (!kick) throw new Error('no kick-machine set');
      const sets = {
        'kick-machine': kick,
        missing: {
          voice: 'tick',
          kit: 'machine',
          samples: [{ file: 'beats/nowhere.mp3', layer: 'mid', key: 37 }],
          gain: 1,
        },
      } as const;
      const bank = await loadBeatSamples(context, sets, '/');
      expect(bank?.size).toBe(1);
      expect(warn).toHaveBeenCalledOnce();
      const other = new AudioContext();
      expect(await loadBeatSamples(other, { missing: sets.missing }, '/')).toBeNull();
      await other.close();
    } finally {
      warn.mockRestore();
      await context.close();
    }
  });
});
