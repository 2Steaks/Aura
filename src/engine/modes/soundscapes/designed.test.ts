/**
 * Recipes (ADR 0026): compiled with their bed, beat, Nature scene and recorded lanes as written;
 * nothing to hear is refused; the Preset sets the Pulse from BPM and kit names, keeps the
 * flagship's music and Scenes for a music bed and nature's profile without one; names the engine
 * doesn't know are refused.
 */
import { describe, expect, it } from 'vitest';
import { pulseTempoRange } from '../../layers/pulse.ts';
import { BEAT_KITS } from '../../pulse/beat-bank.ts';
import { FLAGSHIP_PRESETS, flagshipPreset } from '../catalogue.ts';
import { compileRecipe } from './compile.ts';
import type { DesignedSoundscape } from './designed-file.ts';
import { designedPreset, designedPresets, engineProblems } from './designed.ts';
import warmChords from './warm-chords-birdsong.aura.json';

/** A recorded set of phrases, standing in for whatever ships. */
const SETS = { phrases: { kind: 'phrases' } } as const;

const IDENTITY = {
  id: 'test-recipe',
  category: 'adhd',
  title: 'Test recipe',
  icon: 'pulse',
  description: 'A soft beat over the bed.',
};

describe('a recipe', () => {
  it('compiles its bed, beat and lanes as written, and a Nature scene from its manifest', () => {
    const { file, problems } = compileRecipe(
      {
        ...IDENTITY,
        nature: 'nature.manifest.json',
        bed: { from: 'flagship', levels: { 'harmonic-pad': 0.4 } },
        pulse: { style: 'minimal', tempoBpm: 120, kit: 'machine', level: 0.6 },
        recorded: [{ set: 'phrases', mode: 'sequence', level: 0.5 }],
      },
      {
        id: 'x',
        layers: [
          {
            id: 'rain',
            name: 'rain',
            gainDb: 0,
            source: { type: 'procedural', generator: 'rain' },
          },
        ],
      },
    );
    expect(problems).toEqual([]);
    expect(file).toMatchObject({
      gainDb: 0,
      bed: { from: 'flagship' },
      pulse: { tempoBpm: 120 },
      nature: { mix: { rain: 1 } },
      recorded: [{ set: 'phrases' }],
    });
  });

  it('refuses one with nothing to hear, and an events lane without a rate', () => {
    expect(compileRecipe({ ...IDENTITY }).problems).toContain(
      'nothing to hear: give it a bed, a beat, a nature scene, a recorded lane or a piece',
    );
    expect(
      compileRecipe({ ...IDENTITY, recorded: [{ set: 'pops', mode: 'events', level: 0.5 }] })
        .problems,
    ).toContain('recorded[0].perMinute is not a range within 0–600');
  });
});

describe('a recipe as a Preset', () => {
  const adhd = flagshipPreset('adhd');

  it('sets the Pulse from its BPM and kit, and keeps the flagship music and Scenes', () => {
    const range = pulseTempoRange('minimal');
    const file = {
      ...IDENTITY,
      gainDb: 1,
      bed: { from: 'flagship' },
      pulse: {
        style: 'minimal',
        tempoBpm: range.min + (range.max - range.min) / 4,
        kit: 'acoustic',
        level: 0.5,
      },
    } as DesignedSoundscape;
    const preset = designedPreset(file, adhd);
    const { parameters, levels } = preset.soundscape.layers ?? {};
    expect(levels?.pulse).toBe(0.5);
    expect(parameters?.['pulse.tempo']).toBeCloseTo(0.25, 9);
    expect(parameters?.['pulse.kit']).toBe(BEAT_KITS.indexOf('acoustic'));
    expect(preset.scenes).toBeUndefined();
    expect(preset.acceptance).toBeUndefined();
    expect(preset.controls).toEqual(['intensity', 'texture', 'movement', 'beat']);
  });

  it('without a music bed: Layers silent but the beat, no Scenes, nature’s profile', () => {
    const file = {
      ...IDENTITY,
      gainDb: 0,
      pulse: { style: 'minimal', tempoBpm: 110, level: 0.5 },
    } as DesignedSoundscape;
    const preset = designedPreset(file, adhd);
    expect(preset.soundscape.layers?.levels?.['harmonic-pad']).toBe(0);
    expect(preset.soundscape.layers?.levels?.pulse).toBe(0.5);
    expect(preset.scenes).toEqual([]);
    expect(preset.acceptance).toBe('nature');
    expect(preset.controls).toEqual(['beat']);
  });

  it('refuses names the engine doesn’t know', () => {
    const problems = engineProblems(
      {
        ...IDENTITY,
        gainDb: 0,
        bed: { from: 'silent', levels: { strings: 1 } },
        pulse: { style: 'minimal', tempoBpm: 140, kit: 'cowbells', level: 0.5 },
        recorded: [
          { set: 'nowhere', mode: 'sequence', level: 1 },
          { set: 'phrases', mode: 'events', level: 1, perMinute: [1, 2] },
        ],
        controls: ['volume-knob'],
      } as DesignedSoundscape,
      SETS,
    );
    expect(problems).toEqual([
      'bed.levels has an unknown Layer "strings"',
      `pulse.tempoBpm for minimal is ${pulseTempoRange('minimal').min}–${pulseTempoRange('minimal').max}`,
      `pulse.kit is not one of ${BEAT_KITS.join(', ')}`,
      'recorded set "nowhere" is not in recorded-sets.json',
      'recorded set "phrases" holds phrases, not one-shots for an events lane',
      'controls has an unknown control "volume-knob"',
    ]);
  });

  it('plays an imported piece under its bed, and refuses one not imported', () => {
    const { file, problems } = compileRecipe({
      ...IDENTITY,
      category: 'relax',
      bed: { from: 'flagship' },
      piece: { id: 'warm-chords-birdsong-endless', gainDb: -3 },
    });
    expect(problems).toEqual([]);
    if (!file) return;
    expect(engineProblems(file)).toEqual([]);
    const preset = designedPreset(file, flagshipPreset('relax'));
    expect(preset.piece).toMatchObject({ id: 'warm-chords-birdsong-endless', gainDb: -3 });
    expect(preset.piece?.calibrationDb).toBeCloseTo(8.1, 1);
    expect(engineProblems({ ...file, piece: { id: 'not-imported' } })).toEqual([
      'piece "not-imported" is not imported (npm run import-piece)',
    ]);
  });

  it('plays a piece with its own music without the flagship (ADR 0028)', () => {
    const [preset] = designedPresets(FLAGSHIP_PRESETS, { './w.aura.json': warmChords }, new Set());
    expect(preset?.piece?.id).toBe('warm-chords-birdsong-endless');
    expect(preset?.scenes).toEqual([]);
    expect(preset?.acceptance).toBe('nature');
    expect(Object.values(preset?.soundscape.layers?.levels ?? {}).every((v) => v === 0)).toBe(true);
  });

  it('leaves out a Soundscape whose draft piece the build withholds', () => {
    const files = { './w.aura.json': warmChords };
    const withheld = new Set(['warm-chords-birdsong-endless']);
    expect(designedPresets(FLAGSHIP_PRESETS, files, withheld)).toEqual([]);
  });
});
