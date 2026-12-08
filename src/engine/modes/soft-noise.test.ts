/**
 * Coloured noise (Deep Focus): a coloured-noise bed alone, moving through its own Scenes
 * (ADR 0018). Over ten minutes the conductor changes Scene, yet no tonal Layer ever sounds, and the noise colour stays within its drift either side of the middle. The Mode's
 * flagship still moves through the Mode's own Scenes. Its loudness, envelope, safety and
 * absence of loops are checked with every Preset in acceptance.test.ts and character.test.ts.
 */
import { describe, expect, it } from 'vitest';
import {
  assertNoClicks,
  assertNoLoudnessJump,
  assertNumericallyClean,
  bandProfile,
  bandShare,
  integratedLoudness,
  LISTENING_BANDS,
  truePeak,
} from '../../testing/audio-assertions.ts';
import { at, offlineContext } from '../../testing/render-harness.ts';
import { createEngine, createRandomSource, MODE_DEFINITIONS, PRESETS } from '../index.ts';
import { ACCEPTANCE } from './acceptance.ts';
import { SOFT_NOISE_LIGHT_MAX_PRESENCE, SOFT_NOISE_MAX_PRESENCE } from './catalogue.ts';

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

describe('Coloured noise', () => {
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
      expect(each.colour).toBeLessThanOrEqual(0.53);
    }
  }, 600_000);

  it('leaves the flagship on the Mode’s own Scenes', async () => {
    const samples = await follow('deep-focus.flagship');
    const mode = new Set<string>(MODE_DEFINITIONS['deep-focus'].scenes.map((each) => each.id));
    for (const { scene } of samples) expect(mode.has(scene ?? '')).toBe(true);
  }, 600_000);
});

describe('Coloured noise colour field', () => {
  it('at every corner of the Colour field, on its loudness and within its limits', async () => {
    const preset = PRESETS.find((each) => each.id === 'deep-focus.soft-noise');
    const control = preset?.colour;
    const depth = control?.depth;
    if (!control || !depth) throw new Error('Coloured noise has no Colour field.');
    const { envelope, loudnessLufs, maxTruePeakDbfs, maxHighShare } = ACCEPTANCE['deep-focus'];
    for (const seed of [1, 2, 3])
      for (const value of [control.min, control.max])
        for (const low of [depth.min, depth.max]) {
          for (const intensity of [0.5, 1]) {
            const context = offlineContext(30);
            const engine = createEngine({
              context,
              random: createRandomSource(seed),
              presets: PRESETS,
              modes: MODE_DEFINITIONS,
            });
            engine.setMode('deep-focus', 'deep-focus.soft-noise');
            engine.setParameter(control.parameter, value);
            engine.setParameter(depth.parameter, low);
            engine.setMacro('intensity', intensity);
            engine.start();
            const rendered = await context.startRendering();
            const span = { from: 8 };
            const label = `seed ${seed} colour ${value} low ${low} intensity ${intensity}`;
            const bands = bandProfile(rendered, LISTENING_BANDS, span);
            // The dark, deep quarter keeps the Mode's presence limit; brighter, Coloured noise's
            // own; lighter (the low band back), the field's.
            const presenceLimit =
              low < depth.centre
                ? SOFT_NOISE_LIGHT_MAX_PRESENCE
                : value > control.centre
                  ? SOFT_NOISE_MAX_PRESENCE
                  : envelope.maxPresenceShare;
            expect(bands.presence, `${label} presence`).toBeLessThan(presenceLimit);
            expect(bands.low, `${label} low`).toBeLessThan(envelope.maxLowShare);
            expect(bandShare(rendered, { fromHz: 4000 }, span), `${label} high`).toBeLessThan(
              maxHighShare,
            );
            expect(20 * Math.log10(truePeak(rendered, span)), `${label} peak`).toBeLessThan(
              maxTruePeakDbfs,
            );
            if (intensity === 0.5) {
              // The field moves the colour, not the level: on the Mode's target throughout.
              const loudness = integratedLoudness(rendered, span);
              expect(loudness, `${label} loudness`).toBeGreaterThan(loudnessLufs.min);
              expect(loudness, `${label} loudness`).toBeLessThan(loudnessLufs.max);
            }
          }
        }
  }, 900_000);

  it('follows a fast drag across the field without a click or a jump', async () => {
    const context = offlineContext(20);
    const engine = createEngine({
      context,
      random: createRandomSource(1),
      presets: PRESETS,
      modes: MODE_DEFINITIONS,
    });
    engine.setMode('deep-focus', 'deep-focus.soft-noise');
    engine.start();
    // A drag corner to corner and back, a new position every frame-ish, for four seconds.
    for (let t = 8; t < 12; t += 0.02) {
      const phase = (t - 8) / 4;
      const x = Math.abs(Math.sin(Math.PI * phase * 3));
      const y = Math.abs(Math.cos(Math.PI * phase * 2));
      at(context, t, () => {
        engine.setParameter('organic-noise.brightness', 0.75 * x);
        engine.setParameter('organic-noise.low', y);
      });
    }
    const rendered = await context.startRendering();
    assertNumericallyClean(rendered);
    assertNoClicks(rendered);
    assertNoLoudnessJump(rendered, 3, { from: 6 });
  }, 300_000);
});
