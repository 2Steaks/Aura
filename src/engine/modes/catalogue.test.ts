/**
 * Data checks for the four Mode definitions and their flagship Presets. These catch a preset
 * that would be clamped by validation, a Mode whose designed structure drifts, or a mode that
 * is only a settings change away from another. The audible checks live at the facade seam in
 * the mode tests.
 */
import { describe, expect, it } from 'vitest';
import { validateSoundscape } from '../soundscape/validate.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { FLAGSHIP_PRESETS, MODE_DEFINITIONS, flagshipPreset, presetById } from './catalogue.ts';
import { MODE_IDS, type ModeId } from './mode.ts';
import type { ModeDefinition } from './mode-definition.ts';

const ALLOWED_RATIOS = [1, 9 / 8, 5 / 4, 4 / 3, 3 / 2, 5 / 3, 7 / 4, 15 / 8];
const ALLOWED_TONE_RATIOS = [...ALLOWED_RATIOS, 2, 9 / 4, 8 / 3, 3, 4, 5, 6];

const presetFor = (mode: ModeId) => {
  const preset = FLAGSHIP_PRESETS.find((each) => each.mode === mode);
  if (!preset) throw new Error(`missing preset for ${mode}`);
  return preset;
};
const valid = (mode: ModeId): Soundscape => validateSoundscape(presetFor(mode).soundscape);

describe('the Mode catalogue', () => {
  it('has exactly one flagship Preset per Mode, with unique ids', () => {
    expect(FLAGSHIP_PRESETS).toHaveLength(MODE_IDS.length);
    expect(new Set(FLAGSHIP_PRESETS.map((preset) => preset.id)).size).toBe(MODE_IDS.length);
    expect(new Set(FLAGSHIP_PRESETS.map((preset) => preset.mode)).size).toBe(MODE_IDS.length);
    for (const mode of MODE_IDS) {
      expect(presetFor(mode).mode).toBe(mode);
      expect(flagshipPreset(mode)).toBe(presetFor(mode));
      expect(presetById(presetFor(mode).id)).toBe(presetFor(mode));
    }
    expect(presetById('no-such-preset')).toBeNull();
  });

  it('gives every Mode an id matching its preset and a display name', () => {
    for (const mode of MODE_IDS) {
      const definition = MODE_DEFINITIONS[mode];
      expect(definition.id).toBe(mode);
      expect(definition.name.length).toBeGreaterThan(0);
      expect(definition.character.length).toBeGreaterThan(0);
      expect(valid(mode).id).toBe(presetFor(mode).id);
    }
  });

  it('keeps every reviewed value inside the engine bounds (validation does not clamp it)', () => {
    for (const mode of MODE_IDS) {
      const raw = presetFor(mode).soundscape;
      const soundscape = valid(mode);
      expect(soundscape.frequency.highCutHz).toBe(raw.frequency?.highCutHz);
      expect(soundscape.frequency.lowCutHz).toBe(raw.frequency?.lowCutHz);
      expect(soundscape.modulation.stereoWidth).toBe(raw.modulation?.stereoWidth);
      expect(soundscape.harmony.chordChangeSeconds).toEqual(raw.harmony?.chordChangeSeconds);
      expect(soundscape.harmony.voicingHz.min).toBe(raw.harmony?.voicingHz?.min);
      expect(soundscape.harmony.voicingHz.max).toBe(raw.harmony?.voicingHz?.max);
      expect(soundscape.texture.eventsPerMinute).toEqual(raw.texture?.eventsPerMinute);
      expect(soundscape.space).toEqual(raw.space);
    }
  });

  it('uses only just-intonation ratios from the shared vocabulary', () => {
    for (const mode of MODE_IDS) {
      const raw = presetFor(mode).soundscape;
      for (const ratio of raw.harmony?.pitchSet ?? []) {
        expect(ALLOWED_RATIOS.some((allowed) => Math.abs(allowed - ratio) < 1e-9)).toBe(true);
      }
      for (const shape of raw.harmony?.chordShapes ?? []) {
        for (const tone of shape.tones ?? []) {
          expect(
            ALLOWED_TONE_RATIOS.some((allowed) => Math.abs(allowed - (tone.ratio ?? 0)) < 1e-9),
          ).toBe(true);
        }
      }
    }
  });

  it('keeps the designed structural differences between the Modes', () => {
    const pitchSetSize = MODE_IDS.map((mode) => valid(mode).harmony.pitchSet.length);
    expect(pitchSetSize[0]).toBeLessThan(pitchSetSize[2] as number); // Deep Focus < Relax
    expect(pitchSetSize[2]).toBeLessThan(pitchSetSize[1] as number); // Relax < Creative
    expect(pitchSetSize[3]).toBeLessThan(pitchSetSize[0] as number); // Sleep < Deep Focus

    const highCut = MODE_IDS.map((mode) => valid(mode).frequency.highCutHz);
    expect(highCut[3]).toBeLessThan(highCut[0] as number); // Sleep < Deep Focus
    expect(highCut[0]).toBeLessThan(highCut[2] as number); // Deep Focus < Relax
    expect(highCut[2]).toBeLessThan(highCut[1] as number); // Relax < Creative

    const chordChangeMin = MODE_IDS.map((mode) => valid(mode).harmony.chordChangeSeconds.min);
    expect(chordChangeMin[3]).toBeGreaterThan(chordChangeMin[0] as number); // Sleep slowest
    expect(chordChangeMin[0]).toBeGreaterThan(chordChangeMin[1] as number); // Creative fastest

    const eventDensity = MODE_IDS.map((mode) => valid(mode).texture.eventsPerMinute.max);
    expect(eventDensity[0]).toBe(0); // Deep Focus: steady bed
    expect(eventDensity[3]).toBe(0); // Sleep: steady bed
    expect(eventDensity[2]).toBeLessThan(eventDensity[1] as number); // Relax < Creative

    const levels = MODE_IDS.map((mode) => valid(mode).layers.levels);
    const loudest = (index: number) =>
      Object.entries(levels[index] ?? {}).sort(([, a], [, b]) => b - a)[0]?.[0];
    expect(loudest(0)).toBe('deep-drone'); // Deep Focus drone-led
    expect(loudest(1)).toBe('harmonic-pad'); // Creative pad-led
    expect(loudest(3)).toBe('deep-drone'); // Sleep drone-led
    const relaxLoudest = Object.entries(levels[2] ?? {}).sort(([, a], [, b]) => b - a)[0]?.[0];
    expect(['harmonic-pad', 'atmospheric-foundation']).toContain(relaxLoudest);
  });
});

describe('Mode definitions', () => {
  it('keeps transitions, scene timing and macro defaults inside their designed limits', () => {
    for (const mode of MODE_IDS) {
      const definition = MODE_DEFINITIONS[mode];
      expect(definition.transitionSeconds).toBeGreaterThanOrEqual(10);
      expect(definition.transitionSeconds).toBeLessThanOrEqual(20);
      expect(definition.sceneDwellSeconds.min).toBeGreaterThan(0);
      expect(definition.sceneDwellSeconds.max).toBeGreaterThan(definition.sceneDwellSeconds.min);
      expect(definition.sceneRampSeconds.min).toBeGreaterThan(0);
      expect(definition.sceneRampSeconds.max).toBeGreaterThan(definition.sceneRampSeconds.min);
      expect(definition.maxChangePerMinute.brightness).toBeGreaterThan(0);
      expect(definition.maxChangePerMinute.density).toBeGreaterThan(0);
      expect(definition.maxChangePerMinute.swellDb).toBeGreaterThan(0);
      for (const macro of Object.values(definition.macroDefaults)) {
        expect(macro).toBeGreaterThanOrEqual(0);
        expect(macro).toBeLessThanOrEqual(1);
      }
    }
  });

  it('gives every Mode enough scenes to avoid a short cycle, with positive weights', () => {
    for (const mode of MODE_IDS) {
      const definition = MODE_DEFINITIONS[mode];
      expect(definition.scenes.length).toBeGreaterThanOrEqual(3);
      expect(new Set(definition.scenes.map((scene) => scene.id)).size).toBe(
        definition.scenes.length,
      );
      for (const scene of definition.scenes) {
        expect(scene.weight).toBeGreaterThan(0);
        expect(scene.name.length).toBeGreaterThan(0);
      }
    }
  });

  it('darkens Sleep over the session and gives the other Modes no session curve', () => {
    for (const mode of MODE_IDS) {
      const definition: ModeDefinition = MODE_DEFINITIONS[mode];
      const curve = definition.sessionCurve;
      if (mode === 'sleep') {
        expect(curve).toBeDefined();
        expect(curve?.highCutHz).toBeLessThan(valid(mode).frequency.highCutHz);
        expect(curve?.brightnessDelta).toBeLessThan(0);
        expect(curve?.rateScale).toBeLessThan(1);
        expect(curve?.depthScale).toBeLessThan(1);
      } else {
        expect(curve).toBeUndefined();
      }
    }
  });
});
