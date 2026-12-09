/**
 * The Soundscape kind, settled once (architecture review, candidate 3): every shipped Preset
 * carries its kind and the consequences agree; an ad-hoc Preset still infers one, with a piece
 * under the Mode's music counted as music and a piece without it as a piece.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS } from './catalogue.ts';
import type { ModePreset } from './mode-definition.ts';
import { kindOf, settlePreset } from './soundscape-kind.ts';

const byId = new Map(PRESETS.map((preset) => [preset.id, preset]));

function adHoc(fields: Partial<ModePreset>): ModePreset {
  return {
    id: 'test',
    mode: 'deep-focus',
    name: 'Test',
    soundscape: { id: 'test' },
    ...fields,
  };
}

describe('the Soundscape kind', () => {
  it('is decided once for every shipped Preset', () => {
    expect(byId.get('deep-focus.flagship')?.kind).toBe('music');
    expect(byId.get('deep-focus.soft-noise')?.kind).toBe('noise-bed');
    expect(byId.get('relax.nature')?.kind).toBe('nature');
    expect(byId.get('relax.warm-chords-birdsong')?.kind).toBe('piece');
    for (const preset of PRESETS) expect(preset.kind, preset.id).toBeDefined();
  });

  it('produces the same consequences for every shipped combination', () => {
    for (const preset of PRESETS) {
      const settled = settlePreset(preset);
      expect(settled.kind, preset.id).toBe(preset.kind);
      expect(settled.controls, preset.id).toEqual(preset.controls);
      if (preset.kind === 'music' || preset.kind === 'noise-bed') {
        expect(settled.acceptance, preset.id).toBe('mode');
        expect(settled.scenes, preset.id).toEqual(preset.scenes);
      } else {
        expect(settled.acceptance, preset.id).toBe('nature');
        expect(settled.scenes, preset.id).toEqual([]);
      }
      expect(settled.blendMovesScene, preset.id).toBe(preset.kind === 'nature');
    }
  });

  it('infers a kind for an ad-hoc Preset, and a piece under the Mode’s music stays music', () => {
    expect(kindOf(adHoc({ scenes: [], piece: {} as never }))).toBe('piece');
    expect(kindOf(adHoc({ piece: {} as never }))).toBe('music');
    expect(kindOf(adHoc({ scenes: [], recorded: [] }))).toBe('recordings');
    expect(kindOf(adHoc({}))).toBe('music');
    expect(settlePreset(adHoc({ scenes: [], piece: {} as never })).acceptance).toBe('nature');
  });
});
