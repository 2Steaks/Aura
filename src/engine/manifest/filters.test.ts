/**
 * The player's filters against scipy (`butter(2, f, kind, fs=sr, output='sos')` and soundscape-skills'
 * `dsp.biquad`), as printed by scipy 1.18.1: `[b0, b1, b2, a0, a1, a2]`.
 */
import { describe, expect, it } from 'vitest';
import { butterworth, type IirCoefficients, lowpassFor, shelf, tilt } from './filters.ts';

const SCIPY = {
  'hp-60-48000': [
    0.9944617889581948, -1.9889235779163896, 0.9944617889581948, 1.0, -1.9888929058996532,
    0.9889542499331266,
  ],
  'hp-120-44100': [
    0.9879833041335018, -1.9759666082670035, 0.9879833041335018, 1.0, -1.9758222020741683,
    0.9761110144598384,
  ],
  'lp-7000-48000': [
    0.12531780861353745, 0.2506356172270749, 0.12531780861353745, 1.0, -0.7799706256826998,
    0.2812418601368496,
  ],
  'hp-35-48000': [
    0.9967656396928959, -1.9935312793857918, 0.9967656396928959, 1.0, -1.9935208182718362,
    0.9935417404997461,
  ],
  'highshelf-2000--1.5-0.5-48000': [
    0.8584738602667435, -1.301965297035999, 0.49364159852209516, 1.0, -1.5521153641713523,
    0.6022655259241925,
  ],
  'lowshelf-250-1-0.5-48000': [
    1.0018555966485578, -1.9373370158951053, 0.9365807621659591, 1.0, -1.937396792150683,
    0.9383765825589391,
  ],
};

const flat = ({ feedforward, feedback }: IirCoefficients) => [...feedforward, ...feedback];

function expectClose(actual: number[], expected: number[]): void {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((value, i) => expect(value).toBeCloseTo(expected[i] as number, 12));
}

describe('manifest player filters', () => {
  it('match scipy’s Butterworth sections', () => {
    expectClose(flat(butterworth('highpass', 60, 48000)), SCIPY['hp-60-48000']);
    expectClose(flat(butterworth('highpass', 120, 44100)), SCIPY['hp-120-44100']);
    expectClose(flat(butterworth('lowpass', 7000, 48000)), SCIPY['lp-7000-48000']);
    expectClose(flat(butterworth('highpass', 35, 48000)), SCIPY['hp-35-48000']);
  });

  it('match the engine’s shelves and tilt', () => {
    expectClose(
      flat(shelf('highshelf', 2000, -1.5, 0.5, 48000)),
      SCIPY['highshelf-2000--1.5-0.5-48000'],
    );
    expectClose(flat(shelf('lowshelf', 250, 1, 0.5, 48000)), SCIPY['lowshelf-250-1-0.5-48000']);
    expect(tilt(-0.5, 48000).map(flat)).toEqual([
      flat(shelf('highshelf', 2000, -1.5, 0.5, 48000)),
      flat(shelf('lowshelf', 250, 1, 0.5, 48000)),
    ]);
    expect(tilt(0, 48000)).toEqual([]);
  });

  it('leave out a low-pass at the top of the band, as the engine does', () => {
    expect(lowpassFor(20000, 40000)).toBeNull();
    expect(lowpassFor(20000, 48000)).not.toBeNull();
  });
});
