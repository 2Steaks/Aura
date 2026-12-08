/**
 * The listener's remembered controls (architecture review, candidate 2): one module puts every
 * control back after a Mode change or a start, and a favourite's own override wins.
 */
import { describe, expect, it } from 'vitest';
import { PRESETS, type EngineSnapshot } from '../../engine/index.ts';
import type { EngineHost } from '../engine-host.ts';
import { createMemorySettings } from '../settings.ts';
import { restoreRemembered } from './remembered-controls.ts';

const SOFT_NOISE = PRESETS.find((each) => each.id === 'deep-focus.soft-noise');
const MUSIC = PRESETS.find((each) => each.id === 'deep-focus.flagship');
const NATURE = PRESETS.find((each) => each.id === 'relax.nature');
if (!SOFT_NOISE || !MUSIC || !NATURE) throw new Error('The catalogue lost a fixture.');

/** A host that records the calls a restore makes. */
function recordingHost(engine: Partial<EngineSnapshot> | null = null) {
  const calls: { method: string; args: readonly unknown[] }[] = [];
  const record =
    (method: string) =>
    (...args: unknown[]) => {
      calls.push({ method, args });
    };
  const audio = {
    setMacro: record('setMacro'),
    setLayerLevel: record('setLayerLevel'),
    setParameter: record('setParameter'),
    setPieceLayer: record('setPieceLayer'),
    setNature: record('setNature'),
    getState: () => ({ engine }),
  } as unknown as EngineHost;
  return {
    audio,
    callsTo: (method: string) =>
      calls.filter((each) => each.method === method).map((each) => each.args),
  };
}

const PIECE = {
  id: 'woodland',
  position: 0,
  hasBank: true,
  decodedBytes: 0,
  peakDecodedBytes: 0,
  layers: [
    {
      id: 'bed-forest-air',
      label: 'Forest',
      role: 'bed',
      level: 1,
      muted: false,
      segments: 1,
      unsupported: null,
    },
  ],
};
const SETTINGS = createMemorySettings({
  macros: { 'deep-focus': { intensity: 0.8 } },
  beat: { 'deep-focus.flagship': { on: true, style: 1, tempo: 0.4, level: 0.6 } },
  colours: { 'deep-focus.soft-noise': 1 },
  depths: { 'deep-focus.soft-noise': 0 },
  pieceLayers: { woodland: { 'bed-forest-air': 0.3 } },
  nature: { on: true, x: 0.2, y: 0.8, level: 0.6 },
});

describe('the remembered controls', () => {
  it('puts every control back after a Mode change, as the Soundscape shows them', () => {
    const { audio, callsTo } = recordingHost({
      piece: PIECE,
      overrides: { layerLevels: {}, parameters: {} },
    } as unknown as EngineSnapshot);
    restoreRemembered(audio, SETTINGS, 'deep-focus', SOFT_NOISE, 'mode');

    // Soft Noise shows no listening macro: intensity plays as designed, not as remembered.
    expect(callsTo('setMacro')).toContainEqual(['intensity', 0.5]);
    // It shows no beat, so the Pulse is untouched.
    expect(callsTo('setLayerLevel').filter(([id]) => id === 'pulse')).toHaveLength(0);
    // Its Colour and depth are remembered.
    expect(callsTo('setParameter')).toContainEqual(['organic-noise.brightness', 0.75]);
    expect(callsTo('setParameter')).toContainEqual(['organic-noise.low', 0]);
    // The piece's layer comes back.
    expect(callsTo('setPieceLayer')).toEqual([['bed-forest-air', { level: 0.3 }]]);
    // It shows no Nature: the blender is off.
    expect(callsTo('setNature')).toEqual([[null]]);
  });

  it('puts the beat back on a Soundscape that shows it', () => {
    const { audio, callsTo } = recordingHost();
    restoreRemembered(audio, SETTINGS, 'deep-focus', MUSIC, 'mode');
    expect(callsTo('setLayerLevel')).toContainEqual(['pulse', 0.6]);
    expect(callsTo('setParameter')).toContainEqual(['pulse.style', 1]);
    expect(callsTo('setParameter')).toContainEqual(['pulse.tempo', 0.4]);
  });

  it('puts the Nature blend back only under a Soundscape that shows it', () => {
    const { audio, callsTo } = recordingHost();
    restoreRemembered(audio, SETTINGS, 'relax', NATURE, 'mode');
    expect(callsTo('setNature')).toEqual([[{ x: 0.2, y: 0.8, level: 0.6 }]]);
  });

  it('after a start, leaves the macros and beat to the engine (a favourite may bring its own)', () => {
    const { audio, callsTo } = recordingHost();
    restoreRemembered(audio, SETTINGS, 'deep-focus', MUSIC, 'start');
    expect(callsTo('setMacro')).toHaveLength(0);
    expect(callsTo('setParameter').filter(([id]) => id === 'pulse.style')).toHaveLength(0);
    expect(callsTo('setLayerLevel').filter(([id]) => id === 'pulse')).toHaveLength(0);
  });

  it('a favourite’s own colour override wins over the remembered one, axis by axis', () => {
    const { audio, callsTo } = recordingHost({
      overrides: {
        layerLevels: {},
        parameters: { 'organic-noise.brightness': 0.6 },
      },
    } as unknown as EngineSnapshot);
    restoreRemembered(audio, SETTINGS, 'deep-focus', SOFT_NOISE, 'start');
    expect(callsTo('setParameter')).not.toContainEqual(['organic-noise.brightness', 0.75]);
    // The depth had no override, so the remembered one still applies.
    expect(callsTo('setParameter')).toContainEqual(['organic-noise.low', 0]);
  });
});
