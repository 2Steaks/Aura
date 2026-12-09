/**
 * The extra-source collection (architecture review, candidates 1 and 5): it owns what a Preset
 * puts on Nature, the recorded lanes and the piece, the feed they share, their state and their
 * lifecycle, so the facade names none of them.
 */
import { describe, expect, it } from 'vitest';
import { createControlClock } from './clock/control-clock.ts';
import { createExtraSources } from './extra-sources.ts';
import { PIECE, RATE, testBank } from './manifest/test-piece.ts';
import type { SelectedPreset } from './modes/preset-selection.ts';
import { natureWeights } from './nature/grid.ts';
import { createRandomSource } from './random/random-source.ts';
import { validateSoundscape } from './soundscape/validate.ts';

function selected(extra: Partial<SelectedPreset> = {}): SelectedPreset {
  return {
    soundscape: validateSoundscape(),
    presetId: 'test',
    kind: 'music',
    ...extra,
  };
}

function setup() {
  const context = new OfflineAudioContext({
    numberOfChannels: 2,
    length: 5 * RATE,
    sampleRate: RATE,
  });
  const extras = createExtraSources({
    context,
    random: createRandomSource(7),
    clock: createControlClock(context),
    worklets: false,
    recordings: {},
  });
  return { context, extras };
}

describe('the extra sources', () => {
  it('puts a Preset’s Nature scene, recorded lanes and piece on the sources together', () => {
    const { extras } = setup();
    const scene = { mix: { thunder: 1 }, level: 0.8 };
    extras.select(
      selected({
        nature: scene,
        recorded: [{ set: 'test', mode: 'sequence', level: 0.5 }],
        piece: PIECE,
      }),
      { thunder: -3 },
      0,
    );
    const state = extras.state();
    expect(state.nature.scene).toEqual(scene);
    expect(state.recorded.lanes.map(({ set, mode }) => ({ set, mode }))).toEqual([
      { set: 'test', mode: 'sequence' },
    ]);
    expect(state.piece.id).toBe(PIECE.id);
  });

  it('moves a Nature Soundscape’s scene with the listener’s blend', () => {
    const { extras } = setup();
    const selection = selected({
      nature: { mix: { bonfire: 1 }, level: 0.8 },
      blendMovesScene: true,
    });
    extras.select(selection, {}, 0);
    extras.setNature({ x: 0, y: 0.5, level: 1 }, true, selection);
    expect(extras.state().nature.scene).toEqual({
      mix: natureWeights(0, 0.5),
      level: 0.8,
    });
    expect(extras.state().nature.blend).toEqual({ x: 0, y: 0.5, level: 1 });
  });

  it('leaves the scene alone when the Preset’s blend does not move it', () => {
    const { extras } = setup();
    const scene = { mix: { rain: 1 }, level: 1 };
    const selection = selected({ nature: scene });
    extras.select(selection, {}, 0);
    extras.setNature({ x: 0, y: 0, level: 1 }, true, selection);
    expect(extras.state().nature.scene).toEqual(scene);
  });

  it('feeds the piece through one seam: its bank and its layers', () => {
    const { context, extras } = setup();
    extras.select(selected({ piece: PIECE }), {}, 0);
    extras.setPieceBank(testBank(context, 'noise'));
    expect(extras.state().piece.hasBank).toBe(true);
    extras.setPieceLayer('bed', { level: 0.4 });
    expect(extras.state().piece.layers.find(({ id }) => id === 'bed')?.level).toBe(0.4);
  });

  it('starts, stops and disposes every source without a throw', () => {
    const { extras } = setup();
    extras.select(selected({ piece: PIECE }), {}, 0);
    extras.start();
    extras.setWindDown(0.5);
    extras.stop(2.5);
    extras.dispose(1);
    // Dispose is idempotent, as the facade promises.
    extras.dispose(1);
  });
});
