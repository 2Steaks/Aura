/**
 * Loading a piece's recordings in the app (ADR 0027): only the playing piece's are held, a newer
 * choice wins over a load still under way, and a file that fails is left out. Uses the beat's
 * hits as stand-in recordings.
 */
import { describe, expect, it, vi } from 'vitest';
import type { PieceBank, PieceFile } from '../engine/index.ts';
import { createPieceLoader } from './pieces.ts';

const file = (asset: string, url: string): PieceFile => ({
  asset,
  url,
  start_frame: 0,
  end_frame: 0,
  bytes: 0,
  sha256: '',
});
const A = [file('a', 'beats/kick-machine-mid.mp3'), file('b', 'beats/kick-machine-soft.mp3')];
const B = [file('c', 'beats/kick-machine-mid.mp3')];

describe('loading a piece’s recordings', () => {
  it('hands over the playing piece’s recordings only, the latest choice winning', async () => {
    const context = new AudioContext();
    try {
      const handed: PieceBank[] = [];
      const loader = createPieceLoader(context, (bank) => handed.push(bank), '/');
      loader.load('one', A);
      loader.load('two', B);
      await vi.waitFor(() => expect(handed.some((bank) => bank.has('c'))).toBe(true));
      // each choice first lets the last piece's recordings go; 'one' never lands
      expect(handed.map((bank) => [...bank.keys()])).toEqual([[], [], ['c']]);
      loader.load(null, []);
      expect([...(handed.at(-1)?.keys() ?? [])]).toEqual([]);
    } finally {
      await context.close();
    }
  });

  it('leaves out a recording that fails to load', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const context = new AudioContext();
    try {
      const handed: PieceBank[] = [];
      const loader = createPieceLoader(context, (bank) => handed.push(bank), '/');
      loader.load('one', [...A, file('x', 'pieces/missing.mp3')]);
      await vi.waitFor(() => expect(handed).toHaveLength(2));
      expect([...(handed[1]?.keys() ?? [])]).toEqual(['a', 'b']);
      expect(warn).toHaveBeenCalled();
    } finally {
      warn.mockRestore();
      await context.close();
    }
  });
});
