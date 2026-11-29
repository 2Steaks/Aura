/**
 * The algorithmic room (ADR 0020), judged on its impulse response: the level the convolver's
 * unit-energy IR sets, the decay the Soundscape asks for, the convolver's stereo width, a clean
 * fall to exact silence, and the same Seed giving the same room.
 */
import { describe, expect, it } from 'vitest';
import { SAMPLE_RATE } from '../../testing/render-harness.ts';
import { createRandomSource } from '../random/random-source.ts';
import {
  FeedbackDelayReverb,
  LINES,
  normalisedGain,
  WANDER_RATE_HZ,
  type ReverbRoom,
  type ReverbVoicing,
} from './feedback-delay-reverb.ts';

function voicingFor(seed: number): ReverbVoicing {
  const random = createRandomSource(seed);
  return {
    phases: Array.from({ length: LINES }, () => random.next()),
    ratesHz: Array.from({ length: LINES }, () =>
      random.range(WANDER_RATE_HZ.min, WANDER_RATE_HZ.max),
    ),
  };
}

const VOICING = voicingFor(1);
/** The Soundscape bounds' span of rooms, and darker and brighter damping. */
const ROOMS = [1.5, 4.5, 8, 12].flatMap((decaySeconds) =>
  [2000, 4500, 9000].map((dampingHz) => ({ decaySeconds, dampingHz, preDelaySeconds: 0.03 })),
);

/** Each input channel's response at both outputs, rendered for `seconds`. */
function responses(room: ReverbRoom, seconds: number, voicing = VOICING) {
  const frames = Math.round(seconds * SAMPLE_RATE);
  const impulse = new Float32Array(frames);
  impulse[0] = 1;
  const silence = new Float32Array(frames);
  return [true, false].map((fromLeft) => {
    const reverb = new FeedbackDelayReverb(SAMPLE_RATE, voicing, room);
    const left = new Float32Array(frames);
    const right = new Float32Array(frames);
    reverb.process(fromLeft ? impulse : silence, fromLeft ? silence : impulse, left, right, frames);
    return { left, right };
  });
}

const energy = (data: Float32Array) => data.reduce((sum, sample) => sum + sample * sample, 0);
const db = (power: number) => 10 * Math.log10(power);

describe('the algorithmic room', () => {
  it('passes an uncorrelated input at the level it went in, as the convolver does', () => {
    for (const room of ROOMS) {
      const gain = normalisedGain(SAMPLE_RATE, VOICING, room);
      // Rendered in full (twice the decay), not extrapolated as `normalisedGain` does.
      const each = responses({ ...room, gain }, room.decaySeconds * 2 + 1);
      const total = each.reduce((sum, { left, right }) => sum + energy(left) + energy(right), 0);
      expect(Math.abs(db(total / 2)), JSON.stringify(room)).toBeLessThan(0.5);
    }
  });

  it('decays over the time the Soundscape asks for, highs first', () => {
    for (const room of ROOMS) {
      const gain = normalisedGain(SAMPLE_RATE, VOICING, room);
      const [{ left, right }] = responses({ ...room, gain }, room.decaySeconds * 2 + 1) as [
        { left: Float32Array; right: Float32Array },
      ];
      // Schroeder backward integration; T30 from −5 to −35 dB, times two.
      const remaining = new Float64Array(left.length);
      let sum = 0;
      for (let i = left.length - 1; i >= 0; i--) {
        sum += (left[i] ?? 0) ** 2 + (right[i] ?? 0) ** 2;
        remaining[i] = sum;
      }
      const level = (i: number) => db((remaining[i] ?? 0) / (remaining[0] ?? 1));
      let from = 0;
      while (level(from) > -5) from++;
      let to = from;
      while (level(to) > -35) to++;
      const t30 = (2 * (to - from)) / SAMPLE_RATE;
      // The loop low-pass shortens the broadband decay a little (highs die first); never longer.
      expect(t30, JSON.stringify(room)).toBeGreaterThan(room.decaySeconds * 0.7);
      expect(t30, JSON.stringify(room)).toBeLessThan(room.decaySeconds * 1.05);
    }
  });

  it('is as wide as the convolver, and survives a mono fold-down', () => {
    const room = { decaySeconds: 4.5, dampingHz: 4500, preDelaySeconds: 0.03 };
    const gain = normalisedGain(SAMPLE_RATE, VOICING, room);
    // An uncorrelated stereo input: the sum of the two channels' responses.
    let left = 0;
    let right = 0;
    let cross = 0;
    let mono = 0;
    for (const response of responses({ ...room, gain }, 10)) {
      for (let i = 0; i < response.left.length; i++) {
        const l = response.left[i] ?? 0;
        const r = response.right[i] ?? 0;
        left += l * l;
        right += r * r;
        cross += l * r;
        mono += ((l + r) / 2) ** 2;
      }
    }
    // The convolver's tail correlation is 0.25 (impulse-response.ts).
    expect(cross / Math.sqrt(left * right)).toBeGreaterThan(0.15);
    expect(cross / Math.sqrt(left * right)).toBeLessThan(0.35);
    // A mono fold-down keeps the reverb within 2 dB of the stereo level per channel (an
    // uncorrelated pair loses 3 dB).
    expect(db(mono / ((left + right) / 2))).toBeGreaterThan(-2.5);
  });

  it('falls to exact silence, never to denormals, and stays finite', () => {
    const room = { decaySeconds: 12, dampingHz: 9000, preDelaySeconds: 0.12 };
    const gain = normalisedGain(SAMPLE_RATE, VOICING, room);
    const reverb = new FeedbackDelayReverb(SAMPLE_RATE, VOICING, { ...room, gain });
    const block = 128;
    const loud = Float32Array.from({ length: block }, (_, i) => (i % 2 === 0 ? 1 : -1));
    const quiet = new Float32Array(block);
    const left = new Float32Array(block);
    const right = new Float32Array(block);
    // Full-scale input for a second, then ten minutes of silence.
    let peak = 0;
    for (let b = 0; b < SAMPLE_RATE / block; b++) {
      reverb.process(loud, loud, left, right, block);
      for (const sample of [...left, ...right]) {
        expect(Number.isFinite(sample)).toBe(true);
        peak = Math.max(peak, Math.abs(sample));
      }
    }
    expect(peak).toBeLessThan(8);
    let last = [...left, ...right];
    for (let b = 0; b < (600 * SAMPLE_RATE) / block; b++) {
      reverb.process(quiet, quiet, left, right, block);
      if (b % 2000 === 0 || b === Math.floor((600 * SAMPLE_RATE) / block) - 1) {
        last = [...left, ...right];
        for (const sample of last) {
          expect(Number.isFinite(sample)).toBe(true);
          // Exactly zero, or comfortably above the float32 denormal range.
          expect(sample === 0 || Math.abs(sample) > 1e-30).toBe(true);
        }
      }
    }
    expect(last.every((sample) => sample === 0)).toBe(true);
  });

  it('builds the same room from the same Seed, and a different one from another', () => {
    const room = { decaySeconds: 4.5, dampingHz: 4500, preDelaySeconds: 0.03, gain: 1 };
    const [a] = responses(room, 2, voicingFor(7));
    const [b] = responses(room, 2, voicingFor(7));
    const [c] = responses(room, 2, voicingFor(8));
    expect(a?.left).toEqual(b?.left);
    expect(a?.left).not.toEqual(c?.left);
  });

  it('takes a missing input as silence, and a mono input in both channels', () => {
    const room = { decaySeconds: 2, dampingHz: 4500, preDelaySeconds: 0, gain: 1 };
    const frames = SAMPLE_RATE;
    const impulse = new Float32Array(frames);
    impulse[0] = 1;
    const render = (inLeft?: Float32Array, inRight?: Float32Array) => {
      const reverb = new FeedbackDelayReverb(SAMPLE_RATE, VOICING, room);
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      reverb.process(inLeft, inRight, left, right, frames);
      return left;
    };
    expect(render().every((sample) => sample === 0)).toBe(true);
    expect(render(impulse)).toEqual(render(impulse, impulse));
  });
});
