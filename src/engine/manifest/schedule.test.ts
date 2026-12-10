/**
 * The player's scheduling decisions (architecture review): the gain ramps, segment fades and
 * event placement the player applies, asserted on their own instead of through a test-only
 * hook in the production player.
 */
import { describe, expect, it } from 'vitest';
import { ManifestDecisions } from './plan.ts';
import {
  AUTOMATION_STEP_SECONDS,
  eventDelaySeconds,
  eventPan,
  eventPlan,
  gainRampPoints,
  movingAzimuth,
  segmentFades,
} from './schedule.ts';
import { MANIFEST, PIECE } from './test-piece.ts';
import type { PieceEvent } from './timeline.ts';

const decisions = new ManifestDecisions(MANIFEST, PIECE.catalogue);

describe('gain ramps', () => {
  it('walks the run clock in fixed steps and asks the decisions at each piece time', () => {
    const origin = { context: 10, piece: 100 };
    const points = gainRampPoints(decisions, 'texture', origin, 10, 11);
    expect(points.map((point) => point.contextTime)).toEqual([
      10 + AUTOMATION_STEP_SECONDS,
      10 + 2 * AUTOMATION_STEP_SECONDS,
      10 + 3 * AUTOMATION_STEP_SECONDS,
      10 + 4 * AUTOMATION_STEP_SECONDS,
    ]);
    for (const point of points) {
      expect(point.pieceTime).toBeCloseTo(100 + (point.contextTime - 10), 9);
      expect(point.db).toBeCloseTo(decisions.layerGainDb('texture', point.pieceTime), 9);
    }
  });

  it('is empty when the horizon is already reached', () => {
    expect(gainRampPoints(decisions, 'texture', { context: 0, piece: 0 }, 4, 4)).toEqual([]);
  });
});

describe('segment fades', () => {
  it('has no fade-in at the run’s first and follows the take’s continuity', () => {
    expect(segmentFades(decisions, 'texture', 0).in).toBe('none');
    expect(segmentFades(decisions, 'texture', 1)).toEqual({
      in: 'equal-power',
      out: 'equal-power',
    });
    const sequential = {
      sequentialContiguous: (_layer: string, segment: number) => segment % 2 === 0,
    };
    expect(segmentFades(sequential, 'x', 2).in).toBe('squared');
    expect(segmentFades(sequential, 'x', 1).out).toBe('squared');
  });
});

describe('event placement', () => {
  const event: PieceEvent = {
    layer: 'texture',
    onset_s: 12,
    duration_s: 2,
    gain_db: -6,
    azimuth_deg: 30,
    elevation_deg: 0,
    distance_m: 2,
    pitch_ratio: 1.2,
    stretch: 1.1,
    lowpass_hz: 4000,
    variant: 0,
    seed: 1,
    speed_deg_per_s: 10,
    triggered_by: null,
  };
  const automation = new Map([
    ['texture', { gain_db: { base: -20, segments: [] } }],
  ]) as unknown as ManifestDecisions['automation'];

  it('adds the layer’s curve at the onset, less its base, to the event’s gain', () => {
    const gainDb = (id: string, t: number) => (id === 'texture' && t === event.onset_s ? -17 : 0);
    const plan = eventPlan(
      { automation, gainDb } as Pick<ManifestDecisions, 'automation' | 'gainDb'>,
      { id: 'texture', timing: { fade_in_s: 0.5 } },
      event,
    );
    expect(plan.gainDb).toBeCloseTo(-6 + (-17 - -20), 9);
    expect(plan.rate).toBeCloseTo(1.2 / 1.1, 9);
    expect(plan.fadeInSeconds).toBe(0.5);
    expect(plan.lowpassHz).toBe(4000);
    expect(plan.azimuthDeg).toBe(30);
    expect(plan.speedDegPerS).toBe(10);
  });

  it('pans equal-power, places the far ear, and shelves a rear source', () => {
    const centre = eventPan(0);
    expect(centre.left).toBeCloseTo(Math.SQRT1_2, 9);
    expect(centre.right).toBeCloseTo(Math.SQRT1_2, 9);
    expect(centre.p).toBeCloseTo(0, 9);
    expect(centre.rear).toBe(0);

    const right = eventPan(90);
    expect(right.left).toBeCloseTo(0, 9);
    expect(right.right).toBeCloseTo(1, 9);
    expect(right.p).toBeCloseTo(1, 9);

    const behind = eventPan(180);
    expect(behind.rear).toBe(1);

    expect(eventDelaySeconds(1, 48_000)).toBeCloseTo(Math.round(0.00063 * 48_000) / 48_000, 12);
    expect(eventDelaySeconds(0, 48_000)).toBe(0);
  });

  it('wraps a moving source’s azimuth to −180…180', () => {
    expect(movingAzimuth(170, 20, 1)).toBe(-170);
    expect(movingAzimuth(0, 0, 5)).toBe(0);
  });
});
