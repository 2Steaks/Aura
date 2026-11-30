/**
 * The Nature grid (ADR 0021): at most four sources at once, an equal-power blend, and the
 * layout's places.
 */
import { describe, expect, it } from 'vitest';
import {
  clampNatureBlend,
  NATURE_GRID,
  NATURE_SOURCES,
  natureWeights,
  type NatureSourceId,
} from './grid.ts';

const power = (weights: Record<NatureSourceId, number>) =>
  NATURE_SOURCES.reduce((sum, id) => sum + weights[id] ** 2, 0);
const heard = (weights: Record<NatureSourceId, number>) =>
  NATURE_SOURCES.filter((id) => weights[id] > 0);

describe('the Nature grid', () => {
  it('lists the sources in grid order, row by row', () => {
    expect(NATURE_GRID.flat()).toEqual([...NATURE_SOURCES]);
  });

  it('plays a source alone at its own centre', () => {
    NATURE_GRID.forEach((row, r) =>
      row.forEach((id, c) => {
        const weights = natureWeights(c / 2, r / 2);
        expect(heard(weights)).toEqual([id]);
        expect(weights[id]).toBeCloseTo(1, 12);
      }),
    );
  });

  it('never blends more than the four sources around the marker, at constant power', () => {
    for (let x = 0; x <= 1; x += 0.07) {
      for (let y = 0; y <= 1; y += 0.07) {
        const weights = natureWeights(x, y);
        expect(heard(weights).length).toBeLessThanOrEqual(4);
        expect(power(weights)).toBeCloseTo(1, 12);
      }
    }
  });

  it('blends a whole cell evenly at its middle', () => {
    // Top right: brook, rain, wind, thunder, a storm over the stream.
    const weights = natureWeights(0.75, 0.25);
    expect(heard(weights).sort()).toEqual(['brook', 'rain', 'thunder', 'wind']);
    for (const id of heard(weights)) expect(weights[id]).toBeCloseTo(0.5, 12);
  });

  it('blends two neighbours along an edge on an equal-power curve', () => {
    const weights = natureWeights(1, 0.25);
    expect(heard(weights).sort()).toEqual(['rain', 'thunder']);
    expect(weights.rain).toBeCloseTo(Math.SQRT1_2, 12);
    expect(weights.thunder).toBeCloseTo(Math.SQRT1_2, 12);
  });

  it('clamps positions off the grid onto its edge', () => {
    expect(natureWeights(-3, 7)).toEqual(natureWeights(0, 1));
    expect(clampNatureBlend({ x: -1, y: 2, level: 5 })).toEqual({ x: 0, y: 1, level: 1 });
  });

  it('rejects a blend with a non-finite value', () => {
    expect(clampNatureBlend({ x: NaN, y: 0, level: 1 })).toBeNull();
    expect(clampNatureBlend({ x: 0, y: 0, level: Infinity })).toBeNull();
  });
});
