/**
 * A small piece for the manifest player's tests (test-support code): a sequential bed and a
 * drifting, evolving texture over two recordings, with synthetic recordings at 16 kHz.
 */
import { createRandomSource } from '../random/random-source.ts';
import type { CatalogueAsset, Manifest } from './plan.ts';
import type { Piece, PieceBank } from './player.ts';

export const RATE = 16_000;
export const TAKE_S = 200; // sequential: (200 − 70) / 60 + 1 = 3 slices per pass
export const SHORT_S = 120;

function asset(id: string, seconds: number): CatalogueAsset {
  return {
    id,
    tags: [],
    licence: { type: 'CC0' },
    technical: { duration_s: seconds, sample_rate: RATE },
    frames: seconds * RATE,
  };
}

export const MANIFEST: Manifest = {
  id: 'player-test',
  seed: 3,
  duration: { mode: 'endless', cycle_seconds: 300 },
  mix: { output: { sample_rate: RATE } },
  provenance: { revision: 1 },
  layers: [
    {
      id: 'bed',
      behaviour: 'continuous',
      role: 'bed',
      source: { type: 'recording', asset_ids: ['take'] },
      level: { gain_db: -20 },
      spatial: { azimuth_deg: 0, width: 1 },
      continuity: { order: 'sequential' },
    },
    {
      id: 'texture',
      behaviour: 'continuous',
      role: 'texture',
      source: { type: 'recording', asset_ids: ['a', 'b'] },
      level: { gain_db: -26 },
      spatial: { azimuth_deg: 0, width: 1 },
      continuity: { gain_drift_db: 3, drift_period_s: 40 },
    },
  ],
  evolution: {
    phases: [
      { start_s: 0 },
      {
        start_s: 100,
        modulations: [
          { layer: 'texture', parameter: 'gain_db', to: -20, ramp_s: 60, curve: 's-curve' },
        ],
      },
      {
        start_s: 200,
        modulations: [{ layer: 'texture', parameter: 'gain_db', to: -26, ramp_s: 60 }],
      },
    ],
  },
};

export const PIECE: Piece = {
  id: MANIFEST.id,
  manifest: MANIFEST,
  catalogue: [asset('take', TAKE_S), asset('a', SHORT_S), asset('b', SHORT_S)],
};

/** A smooth test signal: a tone with a slow swell, so any discontinuity stands out. */
export function tone(c: BaseAudioContext, seconds: number, hz: number): AudioBuffer {
  const buffer = c.createBuffer(2, seconds * RATE, RATE);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i += 1) {
      const t = i / RATE;
      data[i] = 0.3 * (1 + 0.5 * Math.sin(0.37 * t + ch)) * Math.sin(2 * Math.PI * hz * t + ch);
    }
  }
  return buffer;
}

/** Steady white noise (its RMS is the same in every slice). */
export function noise(c: BaseAudioContext, seconds: number, seed: number): AudioBuffer {
  const buffer = c.createBuffer(2, seconds * RATE, RATE);
  const random = createRandomSource(seed);
  for (let ch = 0; ch < 2; ch += 1) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < data.length; i += 1) data[i] = 0.2 * (2 * random.next() - 1);
  }
  return buffer;
}

/** Every recording the test piece plays: tones (smooth, for clicks) or noise (steady RMS). */
export function testBank(c: BaseAudioContext, kind: 'tone' | 'noise'): PieceBank {
  return kind === 'tone'
    ? new Map([
        ['take', tone(c, TAKE_S, 220)],
        ['a', tone(c, SHORT_S, 330)],
        ['b', tone(c, SHORT_S, 495)],
      ])
    : new Map([
        ['take', noise(c, TAKE_S, 3)],
        ['a', noise(c, SHORT_S, 1)],
        ['b', noise(c, SHORT_S, 2)],
      ]);
}
