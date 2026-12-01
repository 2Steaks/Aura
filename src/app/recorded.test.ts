/**
 * Loading the recorded sets in the app (ADR 0025): once per context, a set keeps the phrases
 * that load, and nothing loading is never fatal. Uses the beat's hits as stand-in phrases.
 */
import { describe, expect, it, vi } from 'vitest';
import { loadRecorded } from './recorded.ts';

const PHRASES = ['beats/kick-machine-mid.mp3', 'beats/kick-machine-soft.mp3'];

describe('loading the recorded sets', () => {
  it('decodes every phrase of every set, in order, once per context', async () => {
    const context = new AudioContext();
    try {
      const sets = { test: { files: PHRASES } };
      const first = loadRecorded(context, sets, '/');
      expect(loadRecorded(context, sets, '/')).toBe(first);
      const bank = await first;
      expect(bank?.get('test')).toHaveLength(2);
    } finally {
      await context.close();
    }
  });

  it('keeps the phrases that load, drops a set with none, and gives null when none do', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const context = new AudioContext();
    const other = new AudioContext();
    try {
      const bank = await loadRecorded(
        context,
        {
          some: { files: [...PHRASES, 'recorded/nowhere.mp3'] },
          none: { files: ['recorded/nowhere.mp3'] },
        },
        '/',
      );
      expect(bank?.get('some')).toHaveLength(2);
      expect(bank?.has('none')).toBe(false);
      expect(warn).toHaveBeenCalledTimes(2);
      expect(
        await loadRecorded(other, { none: { files: ['recorded/nowhere.mp3'] } }, '/'),
      ).toBeNull();
    } finally {
      warn.mockRestore();
      await context.close();
      await other.close();
    }
  });
});
