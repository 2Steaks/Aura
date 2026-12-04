/**
 * The soundscape-skills engine's filters as IIR coefficients (`soundscape/render/dsp.py`), for
 * `IIRFilterNode`s in the manifest player: second-order Butterworth high- and low-passes
 * (scipy's `butter(2, f, fs=sr)`, bilinear with pre-warping) and the RBJ shelves its master tilt
 * is made of. Computed at the context's rate, checked against scipy's values in `filters.test.ts`.
 */

/** `IIRFilterNode` options: feedforward `b`, feedback `a` (with `a[0]` = 1). */
export interface IirCoefficients {
  readonly feedforward: number[];
  readonly feedback: number[];
}

/** `_clip_hz`: cut-offs stay within 10 Hz and 98% of Nyquist. */
function clipHz(frequency: number, sampleRate: number): number {
  return Math.min(Math.max(frequency, 10), (sampleRate / 2) * 0.98);
}

/** `butter(2, f, kind, fs)`: a second-order Butterworth high- or low-pass. */
export function butterworth(
  kind: 'highpass' | 'lowpass',
  frequency: number,
  sampleRate: number,
): IirCoefficients {
  const k = Math.tan((Math.PI * clipHz(frequency, sampleRate)) / sampleRate);
  const norm = 1 / (1 + Math.SQRT2 * k + k * k);
  const feedback = [1, 2 * (k * k - 1) * norm, (1 - Math.SQRT2 * k + k * k) * norm];
  const b0 = kind === 'highpass' ? norm : k * k * norm;
  const b1 = kind === 'highpass' ? -2 * b0 : 2 * b0;
  return { feedforward: [b0, b1, b0], feedback };
}

/**
 * `dsp.lowpass`'s rule: a cut-off at or above 98% of Nyquist is no filter at all. Null for none.
 */
export function lowpassFor(frequency: number, sampleRate: number): IirCoefficients | null {
  return frequency >= (sampleRate / 2) * 0.98
    ? null
    : butterworth('lowpass', frequency, sampleRate);
}

/** `biquad(kind, f, gain_db, q, sr)` for the shelves (RBJ cookbook). */
export function shelf(
  kind: 'lowshelf' | 'highshelf',
  frequency: number,
  gainDb: number,
  q: number,
  sampleRate: number,
): IirCoefficients {
  const a = 10 ** (gainDb / 40);
  const w = (2 * Math.PI * clipHz(frequency, sampleRate)) / sampleRate;
  const cw = Math.cos(w);
  const s = 2 * Math.sqrt(a) * (Math.sin(w) / (2 * q));
  const [b, d] =
    kind === 'lowshelf'
      ? [
          [
            a * (a + 1 - (a - 1) * cw + s),
            2 * a * (a - 1 - (a + 1) * cw),
            a * (a + 1 - (a - 1) * cw - s),
          ],
          [a + 1 + (a - 1) * cw + s, -2 * (a - 1 + (a + 1) * cw), a + 1 + (a - 1) * cw - s],
        ]
      : [
          [
            a * (a + 1 + (a - 1) * cw + s),
            -2 * a * (a - 1 + (a + 1) * cw),
            a * (a + 1 + (a - 1) * cw - s),
          ],
          [a + 1 - (a - 1) * cw + s, 2 * (a - 1 - (a + 1) * cw), a + 1 - (a - 1) * cw - s],
        ];
  const d0 = d[0] as number;
  return { feedforward: b.map((x) => x / d0), feedback: d.map((x) => x / d0) };
}

/**
 * `dsp.tilt`: a gentle spectral tilt around 1 kHz from two opposing shelves, high first. Empty for
 * no tilt.
 */
export function tilt(dbPerOctave: number, sampleRate: number): IirCoefficients[] {
  if (dbPerOctave === 0) return [];
  return [
    shelf('highshelf', 2000, dbPerOctave * 3, 0.5, sampleRate),
    shelf('lowshelf', 250, -dbPerOctave * 2, 0.5, sampleRate),
  ];
}
