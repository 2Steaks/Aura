/**
 * Soft Noise (Deep Focus): a coloured-noise bed alone, moving through its own Scenes
 * (ADR 0018). Over ten minutes the conductor changes Scene, yet no tonal Layer ever sounds, and the noise colour stays within its drift either side of the middle. The Mode's
 * flagship still moves through the Mode's own Scenes. Its loudness, envelope, safety and
 * absence of loops are checked with every Preset in acceptance.test.ts and character.test.ts.
 */
import { describe, expect, it } from 'vitest';
import { at, offlineContext } from '../../testing/render-harness.ts';
import { createEngine, createRandomSource, MODE_DEFINITIONS, PRESETS } from '../index.ts';

const SECONDS = 600;

async function follow(presetId: string) {
  const context = offlineContext(SECONDS);
  const engine = createEngine({
    context,
    random: createRandomSource(1),
    presets: PRESETS,
    modes: MODE_DEFINITIONS,
  });
  engine.setMode('deep-focus', presetId);
  engine.start();
  const samples: {
    scene: string | null;
    pad: number;
    foundation: number;
    drone: number;
    colour: number;
  }[] = [];
  for (let t = 5; t < SECONDS; t += 5) {
    at(context, t, () => {
      const state = engine.getState();
      samples.push({
        scene: state.scene?.id ?? null,
        pad: state.layerLevels['harmonic-pad'],
        foundation: state.layerLevels['atmospheric-foundation'],
        drone: state.layerLevels['deep-drone'],
        colour: state.parameters['organic-noise.brightness'],
      });
    });
  }
  await context.startRendering();
  return samples;
}

describe('Soft Noise', () => {
  it('moves through its own Scenes, nothing tonal ever sounding, the colour near the middle', async () => {
    const samples = await follow('deep-focus.soft-noise');
    const scenes = new Set(samples.map((each) => each.scene));
    const own = new Set(
      PRESETS.find((each) => each.id === 'deep-focus.soft-noise')?.scenes?.map((each) => each.id),
    );
    expect(scenes.size).toBeGreaterThan(1);
    for (const scene of scenes) expect(own.has(scene ?? '')).toBe(true);
    for (const each of samples) {
      expect(each.pad).toBe(0);
      expect(each.foundation).toBe(0);
      expect(each.drone).toBe(0);
      expect(each.colour).toBeGreaterThanOrEqual(0.4);
      expect(each.colour).toBeLessThanOrEqual(0.58);
    }
  }, 600_000);

  it('leaves the flagship on the Mode’s own Scenes', async () => {
    const samples = await follow('deep-focus.flagship');
    const mode = new Set<string>(MODE_DEFINITIONS['deep-focus'].scenes.map((each) => each.id));
    for (const { scene } of samples) expect(mode.has(scene ?? '')).toBe(true);
  }, 600_000);
});
