/**
 * A piece through the Engine facade (ADR 0027): a Preset carries it, `setPieceBank` gives it its
 * recordings, `setPieceLayer` controls its layers, and the snapshot shows it.
 */
import { describe, expect, it } from 'vitest';
import { createEngine } from '../engine.ts';
import { createRandomSource } from '../random/random-source.ts';
import { at } from '../../testing/render-harness.ts';
import { PIECE, RATE, testBank } from './test-piece.ts';

describe('a piece in the engine', () => {
  it('plays under its Preset, controlled and observed through the facade', async () => {
    const context = new OfflineAudioContext({
      numberOfChannels: 2,
      length: 12 * RATE,
      sampleRate: RATE,
    });
    const engine = createEngine({
      context,
      random: createRandomSource(5),
      presets: [
        { id: 'with-piece', mode: 'relax', name: 'With a piece', soundscape: {}, piece: PIECE },
        { id: 'plain', mode: 'relax', name: 'Plain', soundscape: {} },
      ],
    });
    engine.setMode('relax', 'with-piece');
    expect(engine.getState().piece).toMatchObject({ id: PIECE.id, hasBank: false, position: null });
    engine.setPieceBank(testBank(context, 'noise'));
    engine.setPieceLayer('texture', { level: 0.5 });
    engine.setPieceLayer('no-such-layer', { muted: true });
    engine.start();
    let playing: ReturnType<typeof engine.getState>['piece'] | null = null;
    at(context, 5, () => {
      playing = engine.getState().piece;
      engine.setMode('relax', 'plain');
    });
    await context.startRendering();
    expect(playing).toMatchObject({ id: PIECE.id, hasBank: true });
    const layers = (playing as unknown as ReturnType<typeof engine.getState>['piece']).layers;
    expect(layers.map(({ id, level, muted }) => [id, level, muted])).toEqual([
      ['bed', 1, false],
      ['texture', 0.5, false],
    ]);
    expect(engine.getState().piece.id).toBeNull();
  });
});
