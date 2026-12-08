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
  sceneWeights,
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
    // Top right: brook, crickets, wind, thunder, a summer night by the stream.
    const weights = natureWeights(0.75, 0.25);
    expect(heard(weights).sort()).toEqual(['brook', 'crickets', 'thunder', 'wind']);
    for (const id of heard(weights)) expect(weights[id]).toBeCloseTo(0.5, 12);
  });

  it('blends two neighbours along an edge on an equal-power curve', () => {
    const weights = natureWeights(1, 0.25);
    expect(heard(weights).sort()).toEqual(['crickets', 'thunder']);
    expect(weights.crickets).toBeCloseTo(Math.SQRT1_2, 12);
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

describe('a designed scene’s weights (ADR 0024)', () => {
  it('keeps the mix’s balance at the blend’s constant power', () => {
    const weights = sceneWeights({ rain: 1, leaves: 0.5 });
    expect(heard(weights).sort()).toEqual(['leaves', 'rain']);
    expect(weights.rain / weights.leaves).toBeCloseTo(2, 12);
    expect(power(weights)).toBeCloseTo(1, 12);
  });

  it('plays only the strongest four sources', () => {
    const weights = sceneWeights({ birds: 0.2, brook: 1, rain: 0.9, wind: 0.8, waves: 0.7 });
    expect(heard(weights).sort()).toEqual(['brook', 'rain', 'waves', 'wind']);
    expect(power(weights)).toBeCloseTo(1, 12);
  });

  it('ignores zero, negative, non-finite and unknown entries; nothing left is silence', () => {
    const mix = { rain: 0, wind: -1, brook: Number.NaN, owls: 1 } as Record<string, number>;
    expect(heard(sceneWeights(mix))).toEqual([]);
    expect(heard(sceneWeights({ ...mix, birds: 0.3 }))).toEqual(['birds']);
  });
});
