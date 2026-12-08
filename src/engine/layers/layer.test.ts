/**
 * The tonal Layers' beat-rate floor (audio-engine ticket 13): the movement Parameter can
 * still every drift, but it can no longer slow the pairs' beating below the calmest rate any
 * Mode uses. Below it, the beats swell for minutes and at 0 they lock in phase and get louder.
 */
import { describe, expect, it } from 'vitest';
import { BEAT_RATE_FLOOR, beatRateMovement } from './layer.ts';

describe('the pairs’ beat-rate floor', () => {
  it('is Sleep’s designed pad rate, so no shipped shimmer changes', () => {
    expect(BEAT_RATE_FLOOR).toBe(0.15);
  });

  it('caps low movement at the floor and passes every value above it through', () => {
    for (const low of [0, 0.01, 0.06, 0.1, BEAT_RATE_FLOOR]) {
      expect(beatRateMovement(low), `movement ${low}`).toBe(BEAT_RATE_FLOOR);
    }
    for (const above of [0.2, 0.25, 0.3, 0.5, 0.6, 1]) {
      expect(beatRateMovement(above), `movement ${above}`).toBe(above);
    }
  });
});
