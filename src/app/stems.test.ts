/**
 * Loading the recorded stems in the app (ADR 0025): once per context, a set keeps the phrases
 * that load, and nothing loading is never fatal. Uses the beat's hits as stand-in phrases.
 */
import { describe, expect, it, vi } from 'vitest';
import { loadStems } from './stems.ts';

const PHRASES = ['beats/kick-machine-mid.mp3', 'beats/kick-machine-soft.mp3'];

describe('loading the stems', () => {
  it('decodes every phrase of every set, in order, once per context', async () => {
    const context = new AudioContext();
    try {
      const sets = { test: { rootHz: 110, phrases: PHRASES } };
      const first = loadStems(context, sets, '/');
      expect(loadStems(context, sets, '/')).toBe(first);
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
      const bank = await loadStems(
        context,
        {
          some: { rootHz: 110, phrases: [...PHRASES, 'stems/nowhere.mp3'] },
          none: { rootHz: 110, phrases: ['stems/nowhere.mp3'] },
        },
        '/',
      );
      expect(bank?.get('some')).toHaveLength(2);
      expect(bank?.has('none')).toBe(false);
      expect(warn).toHaveBeenCalledTimes(2);
      expect(
        await loadStems(other, { none: { rootHz: 110, phrases: ['stems/nowhere.mp3'] } }, '/'),
      ).toBeNull();
    } finally {
      warn.mockRestore();
      await context.close();
      await other.close();
    }
  });
});
