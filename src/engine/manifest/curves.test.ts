/**
 * The crossfade curves the manifest player schedules (architecture review, candidate 3): tested
 * directly, so a wrong curve fails here rather than only in a long render.
 */
import { describe, expect, it } from 'vitest';
import { SEGMENT_S, SEGMENT_XFADE_S } from './plan.ts';
import { equalPower, segmentEnvelope } from './curves.ts';

const HALF = Math.SQRT1_2;

describe('the manifest player’s curves', () => {
  it('eases an equal-power fade from silence to full, and back', () => {
    expect(equalPower(0, true)).toBe(0);
    expect(equalPower(0.5, true)).toBeCloseTo(HALF, 12);
    expect(equalPower(1, true)).toBe(1);
    expect(equalPower(0, false)).toBe(1);
    expect(equalPower(0.5, false)).toBeCloseTo(HALF, 12);
    expect(equalPower(1, false)).toBeCloseTo(0, 12);
    // Equal power: a rising and a falling fade meeting in the middle sum to one.
    expect(equalPower(0.5, true) ** 2 + equalPower(0.5, false) ** 2).toBeCloseTo(1, 12);
    // Clamped outside 0–1 rather than extrapolated.
    expect(equalPower(-1, true)).toBe(0);
    expect(equalPower(2, true)).toBe(1);
  });

  it('holds a slice at full between its fade-in and fade-out, and ends in silence', () => {
    const rising = (t: number) => segmentEnvelope(t, 'equal-power', 'equal-power');
    expect(rising(0)).toBe(0);
    expect(rising(SEGMENT_XFADE_S / 2)).toBeCloseTo(HALF, 12);
    expect(rising(SEGMENT_XFADE_S)).toBe(1);
    expect(rising(SEGMENT_S)).toBe(1);
    expect(rising(SEGMENT_S + SEGMENT_XFADE_S / 2)).toBeCloseTo(HALF, 12);
    expect(rising(SEGMENT_S + SEGMENT_XFADE_S)).toBeCloseTo(0, 12);
    // 'none' is a hard start; the slice is still faded out.
    expect(segmentEnvelope(0, 'none', 'equal-power')).toBe(1);
  });

  it('squares the curve where a sequential take continues on identical audio', () => {
    expect(segmentEnvelope(SEGMENT_XFADE_S / 2, 'squared', 'equal-power')).toBeCloseTo(0.5, 12);
    expect(segmentEnvelope(SEGMENT_S + SEGMENT_XFADE_S / 2, 'none', 'squared')).toBeCloseTo(
      0.5,
      12,
    );
    expect(segmentEnvelope(SEGMENT_XFADE_S / 2, 'equal-power', 'equal-power')).toBeCloseTo(
      HALF,
      12,
    );
  });
});
