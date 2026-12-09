/**
 * Data checks for the four Mode definitions and their flagship Presets. These catch a preset
 * that would be clamped by validation, a Mode whose designed structure drifts, or a mode that
 * is only a settings change away from another. The audible checks live at the facade seam in
 * the mode tests.
 */
import { describe, expect, it } from 'vitest';
import { validateSoundscape } from '../soundscape/validate.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import {
  FLAGSHIP_PRESETS,
  MODE_DEFINITIONS,
  PRESETS,
  flagshipPreset,
  presetById,
} from './catalogue.ts';
import { SOUNDSCAPE_CONTROLS } from './mode-definition.ts';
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

  it('gives every Soundscape its own controls (ADR 0023): known, once each, Colour where it has one', () => {
    for (const preset of PRESETS) {
      expect(preset.controls, preset.id).toBeDefined();
      expect(preset.kind, preset.id).toBeDefined();
      const controls = preset.controls ?? [];
      // A piece without the Mode's music has its layers' sliders instead (ADR 0028); the
      // music and rendered-bed kinds always offer at least one control.
      if (preset.kind === 'music' || preset.kind === 'noise-bed') {
        expect(controls.length, preset.id).toBeGreaterThan(0);
      }
      expect(new Set(controls).size, preset.id).toBe(controls.length);
      for (const each of controls) expect(SOUNDSCAPE_CONTROLS, preset.id).toContain(each);
      expect(controls.includes('colour'), preset.id).toBe(preset.colour !== undefined);
    }
  });

  it('gives every Soundscape an icon (ADR 0023)', () => {
    for (const preset of PRESETS) expect(preset.icon, preset.id).toMatch(/^[a-z-]+$/);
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
    const pitchSetSize = (mode: ModeId) => valid(mode).harmony.pitchSet.length;
    expect(pitchSetSize('deep-focus')).toBeLessThan(pitchSetSize('relax'));
    expect(pitchSetSize('sleep')).toBeLessThan(pitchSetSize('deep-focus'));

    const highCut = (mode: ModeId) => valid(mode).frequency.highCutHz;
    expect(highCut('sleep')).toBeLessThan(highCut('deep-focus'));
    expect(highCut('deep-focus')).toBeLessThan(highCut('relax'));

    const chordChangeMin = (mode: ModeId) => valid(mode).harmony.chordChangeSeconds.min;
    expect(chordChangeMin('sleep')).toBeGreaterThan(chordChangeMin('deep-focus')); // Sleep slowest

    const eventDensity = (mode: ModeId) => valid(mode).texture.eventsPerMinute.max;
    expect(eventDensity('deep-focus')).toBe(0); // Deep Focus: steady bed
    expect(eventDensity('sleep')).toBe(0); // Sleep: steady bed
    expect(eventDensity('relax')).toBeGreaterThan(0);

    const loudest = (mode: ModeId) =>
      Object.entries(valid(mode).layers.levels).sort(([, a], [, b]) => b - a)[0]?.[0];
    expect(loudest('deep-focus')).toBe('deep-drone'); // Deep Focus drone-led
    expect(loudest('sleep')).toBe('deep-drone'); // Sleep drone-led
    expect(['harmonic-pad', 'atmospheric-foundation']).toContain(loudest('relax'));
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
