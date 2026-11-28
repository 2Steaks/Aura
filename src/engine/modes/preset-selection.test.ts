/**
 * Preset selection precedence, without an audio context: explicit soundscapes first, then the
 * Mode's first Preset, then neutral; a Preset id only selects within its own Mode.
 */
import { describe, expect, it } from 'vitest';
import { createPresetSelection } from './preset-selection.ts';
import type { ModePreset } from './mode-definition.ts';

const presets: readonly ModePreset[] = [
  {
    id: 'a',
    mode: 'deep-focus',
    name: 'A',
    soundscape: { id: 'a', frequency: { highCutHz: 4000 } },
  },
  {
    id: 'b',
    mode: 'deep-focus',
    name: 'B',
    soundscape: { id: 'b', frequency: { highCutHz: 6000 } },
  },
  {
    id: 'c',
    mode: 'sleep',
    name: 'C',
    soundscape: { id: 'c', frequency: { highCutHz: 3000 } },
  },
];

describe('createPresetSelection', () => {
  it("uses the Mode's first Preset as its default", () => {
    const selection = createPresetSelection(presets, {});
    const deepFocus = selection.defaultFor('deep-focus');
    expect(deepFocus.presetId).toBe('a');
    expect(deepFocus.soundscape.id).toBe('a');
    expect(selection.defaultFor('sleep').presetId).toBe('c');
  });

  it('lets an explicit soundscape win, with no Preset id', () => {
    const selection = createPresetSelection(presets, {
      'deep-focus': { id: 'explicit', frequency: { highCutHz: 5000 } },
    });
    const resolved = selection.defaultFor('deep-focus');
    expect(resolved.presetId).toBeNull();
    expect(resolved.soundscape.id).toBe('explicit');
    expect(resolved.soundscape.frequency.highCutHz).toBe(5000);
  });

  it('falls back to neutral when there is neither a soundscape nor a Preset', () => {
    const selection = createPresetSelection([], {});
    const resolved = selection.defaultFor('creative');
    expect(resolved.presetId).toBeNull();
    expect(resolved.soundscape.id).toBe('neutral');
  });

  it('selects a Preset by id only within its own Mode', () => {
    const selection = createPresetSelection(presets, {});
    expect(selection.byId('deep-focus', 'b')?.soundscape.id).toBe('b');
    expect(selection.byId('sleep', 'b')).toBeNull();
    expect(selection.byId('deep-focus', 'missing')).toBeNull();
  });

  it('validates a Preset once, clamping hostile values', () => {
    const selection = createPresetSelection(
      [
        {
          id: 'hostile',
          mode: 'creative',
          name: 'Hostile',
          soundscape: { id: 'hostile', frequency: { highCutHz: 99_999, lowCutHz: 1 } },
        },
      ],
      {},
    );
    const resolved = selection.defaultFor('creative');
    expect(resolved.soundscape.frequency.highCutHz).toBeLessThanOrEqual(12_000);
    expect(resolved.soundscape.frequency.lowCutHz).toBeGreaterThanOrEqual(25);
  });
});
