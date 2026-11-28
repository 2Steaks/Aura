/**
 * Voice-leading in every flagship vocabulary (sound design ticket 08): each chord change sounds
 * at most two new tones and holds the rest. Deep Focus is checked over fifteen minutes in
 * `deep-focus-evolution.test.ts`; this covers Creative, Relax and Sleep, each long enough for
 * several changes on its own chord-change range, with the conductor running.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { at, offlineContext } from '../../testing/render-harness.ts';
import { createEngine, createRandomSource, FLAGSHIP_PRESETS, MODE_DEFINITIONS } from '../index.ts';
import type { ModeId } from './mode.ts';

const SEED = 1;
const SAMPLE_EVERY_SECONDS = 10;
/** Long enough for at least four changes at each Mode's slowest chord-change gap. */
const RENDER_SECONDS: Readonly<Record<Exclude<ModeId, 'deep-focus'>, number>> = {
  creative: 360,
  relax: 600,
  sleep: 900,
};
const MIN_CHANGES = 4;
/** The sound-design language's limit (and the director's `MAX_MOVING_VOICES`). */
const MAX_MOVED = 2;

/** Tones of `next` not sounding in `previous` (within a few cents): the voices that moved. */
function movedVoices(previous: readonly number[], next: readonly number[]): number {
  const same = (a: number, b: number) => Math.abs(1200 * Math.log2(a / b)) < 5;
  return next.filter((tone) => !previous.some((held) => same(held, tone))).length;
}

const describeChord = (tones: readonly number[]) => tones.map((hz) => hz.toFixed(1)).join(' ');

async function chordsOf(mode: ModeId, seconds: number): Promise<number[][]> {
  const context = offlineContext(seconds);
  const engine = createEngine({
    context,
    random: createRandomSource(SEED),
    presets: FLAGSHIP_PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode(mode);
  engine.start();
  const chords: number[][] = [];
  let index = -1;
  for (let t = SAMPLE_EVERY_SECONDS; t < seconds; t += SAMPLE_EVERY_SECONDS) {
    at(context, t, () => {
      const { chord } = engine.getState().harmony;
      if (chord.index !== index) {
        index = chord.index;
        chords.push([...chord.tonesHz]);
      }
    });
  }
  await context.startRendering();
  return chords;
}

describe('voice-leading in the Creative, Relax and Sleep vocabularies', () => {
  const chords: Partial<Record<ModeId, number[][]>> = {};

  beforeAll(async () => {
    const modes = Object.keys(RENDER_SECONDS) as (keyof typeof RENDER_SECONDS)[];
    const results = await Promise.all(modes.map((mode) => chordsOf(mode, RENDER_SECONDS[mode])));
    for (const [i, mode] of modes.entries()) chords[mode] = results[i] ?? [];
  }, 600_000);

  for (const mode of Object.keys(RENDER_SECONDS) as ModeId[]) {
    it(`${mode}: every chord change moves at most two voices`, () => {
      const sequence = chords[mode] ?? [];
      expect(sequence.length).toBeGreaterThanOrEqual(MIN_CHANGES + 1);
      for (let i = 1; i < sequence.length; i++) {
        const previous = sequence[i - 1] ?? [];
        const next = sequence[i] ?? [];
        expect(
          movedVoices(previous, next),
          `${describeChord(previous)} → ${describeChord(next)}`,
        ).toBeLessThanOrEqual(MAX_MOVED);
      }
    });
  }
});
