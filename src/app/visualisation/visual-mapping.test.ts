/**
 * The visual mapping (ticket 04): bounded whatever the input, distinct per Mode, faster and
 * rougher with more movement, nearly still under reduced motion, calm when paused, and
 * continuous: small input changes give small output changes, and smoothing never cuts.
 */
import { describe, expect, it } from 'vitest';
import { MODE_IDS, type EngineSnapshot, type ModeId } from '../../engine/index.ts';
import { createSilentEngine } from '../testing/fake-engine.ts';
import {
  SCALARS,
  VISUAL_BOUNDS,
  levelFromDbfs,
  smoothToward,
  visualTarget,
  type VisualInput,
  type VisualParams,
} from './visual-mapping.ts';

function snapshotIn(mode: ModeId, playing = true): EngineSnapshot {
  const engine = createSilentEngine(1);
  engine.setMode(mode);
  if (playing) engine.start();
  const snapshot = engine.getState();
  engine.dispose();
  return snapshot;
}

const SNAPSHOTS = Object.fromEntries(MODE_IDS.map((mode) => [mode, snapshotIn(mode)])) as Record<
  ModeId,
  EngineSnapshot
>;

function input(mode: ModeId, overrides: Partial<VisualInput> = {}): VisualInput {
  return { snapshot: SNAPSHOTS[mode], mode, level: 0.5, reducedMotion: false, ...overrides };
}

function withMacros(snapshot: EngineSnapshot, macros: Partial<EngineSnapshot['appliedMacros']>) {
  return { ...snapshot, appliedMacros: { ...snapshot.appliedMacros, ...macros } };
}

function assertBounded(params: VisualParams) {
  for (const key of SCALARS) {
    const { min, max } = VISUAL_BOUNDS[key];
    expect(params[key], key).toBeGreaterThanOrEqual(min);
    expect(params[key], key).toBeLessThanOrEqual(max);
  }
  for (const colour of Object.values(params.palette)) {
    for (const channel of colour) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(255);
    }
  }
}

describe('visual mapping', () => {
  it('stays within bounds for any input, including hostile values', () => {
    const extremes = [-1e9, -1, 0, 0.5, 1, 2, 1e9, Number.NaN, Infinity, -Infinity];
    for (const mode of MODE_IDS) {
      for (const value of extremes) {
        const hostile: EngineSnapshot = {
          ...withMacros(SNAPSHOTS[mode], {
            movement: value,
            intensity: value,
            space: value,
            texture: value,
          }),
          windDown: value,
          movement: { phase: value, brightness: value, swellDb: value },
        };
        for (const reducedMotion of [false, true]) {
          assertBounded(visualTarget({ snapshot: hostile, mode, level: value, reducedMotion }));
        }
      }
      assertBounded(visualTarget({ snapshot: null, mode, level: 0, reducedMotion: false }));
    }
  });

  it('gives each Mode its own palette and motion profile', () => {
    const looks = MODE_IDS.map((mode) => visualTarget(input(mode)));
    for (let a = 0; a < looks.length; a++) {
      for (let b = a + 1; b < looks.length; b++) {
        const [x, y] = [looks[a], looks[b]];
        if (!x || !y) throw new Error('missing');
        expect(x.palette).not.toEqual(y.palette);
        const motion = (p: VisualParams) => [p.flowSpeed, p.turbulence, p.breathingRate];
        expect(motion(x)).not.toEqual(motion(y));
      }
    }
    // Sleep is the slowest and dimmest; Creative the liveliest.
    const by = Object.fromEntries(MODE_IDS.map((mode, i) => [mode, looks[i]])) as Record<
      ModeId,
      VisualParams
    >;
    for (const mode of ['deep-focus', 'creative', 'relax'] as const) {
      expect(by.sleep.flowSpeed).toBeLessThan(by[mode].flowSpeed);
      expect(by.sleep.brightness).toBeLessThan(by[mode].brightness);
      expect(by.creative.flowSpeed).toBeGreaterThanOrEqual(by[mode].flowSpeed);
    }
  });

  it('more movement flows faster and folds more', () => {
    for (const mode of MODE_IDS) {
      const at = (movement: number) =>
        visualTarget(input(mode, { snapshot: withMacros(SNAPSHOTS[mode], { movement }) }));
      const [still, designed, lively] = [at(0), at(0.5), at(1)];
      expect(designed.flowSpeed).toBeGreaterThan(still.flowSpeed);
      expect(lively.flowSpeed).toBeGreaterThan(designed.flowSpeed);
      expect(lively.turbulence).toBeGreaterThan(still.turbulence);
      expect(lively.breathingRate).toBeGreaterThan(still.breathingRate);
    }
  });

  it('reduced motion keeps motion near zero, whatever the movement', () => {
    for (const mode of MODE_IDS) {
      const lively = withMacros(SNAPSHOTS[mode], { movement: 1 });
      const reduced = visualTarget(input(mode, { snapshot: lively, reducedMotion: true }));
      expect(reduced.flowSpeed).toBeLessThanOrEqual(0.02);
      expect(reduced.breathingDepth).toBe(0);
      expect(reduced.breathingRate).toBe(VISUAL_BOUNDS.breathingRate.min);
    }
  });

  it('paused settles to a slower, dimmer calm, never to nothing', () => {
    for (const mode of MODE_IDS) {
      const playing = visualTarget(input(mode));
      const paused = visualTarget(input(mode, { snapshot: snapshotIn(mode, false) }));
      expect(paused.flowSpeed).toBeLessThan(playing.flowSpeed * 0.5);
      expect(paused.brightness).toBeLessThan(playing.brightness);
      expect(paused.brightness).toBeGreaterThan(0.1);
      expect(paused.flowSpeed).toBeGreaterThan(0);
    }
  });

  it('a Sleep wind-down dims the field', () => {
    const awake = visualTarget(input('sleep'));
    const windingDown = visualTarget(
      input('sleep', { snapshot: { ...SNAPSHOTS.sleep, windDown: 0.9 } }),
    );
    expect(windingDown.brightness).toBeLessThan(awake.brightness * 0.6);
  });

  it('small input changes give small output changes', () => {
    for (const mode of MODE_IDS) {
      for (const macro of ['movement', 'intensity', 'space', 'texture'] as const) {
        for (let value = 0; value < 1; value += 0.05) {
          const a = visualTarget(
            input(mode, { snapshot: withMacros(SNAPSHOTS[mode], { [macro]: value }) }),
          );
          const b = visualTarget(
            input(mode, { snapshot: withMacros(SNAPSHOTS[mode], { [macro]: value + 0.01 }) }),
          );
          for (const key of SCALARS) {
            const range = VISUAL_BOUNDS[key].max - VISUAL_BOUNDS[key].min;
            expect(Math.abs(a[key] - b[key]) / range, `${mode} ${macro} ${key}`).toBeLessThan(0.02);
          }
        }
      }
      // And the output level.
      const quiet = visualTarget(input(mode, { level: 0.5 }));
      const louder = visualTarget(input(mode, { level: 0.51 }));
      expect(Math.abs(quiet.brightness - louder.brightness)).toBeLessThan(0.01);
    }
  });

  it('smoothing moves slowly towards a new target, never in a cut', () => {
    const from = visualTarget(input('deep-focus'));
    const to = visualTarget(input('sleep', { snapshot: snapshotIn('sleep', false) }));
    let current = from;
    // 60 frames a second for 10 seconds: each frame moves less than 1% of the gap.
    for (let frame = 0; frame < 600; frame++) {
      const next = smoothToward(current, to, 1 / 60);
      for (const key of SCALARS) {
        const gap = Math.abs(to[key] - from[key]);
        expect(Math.abs(next[key] - current[key])).toBeLessThanOrEqual(gap * 0.01 + 1e-12);
      }
      current = next;
    }
    // After 10 s it has all but arrived.
    for (const key of SCALARS) expect(current[key]).toBeCloseTo(to[key], 1);
    // A long stall (a hidden tab) jumps no further than the target.
    const after = smoothToward(from, to, 3600);
    for (const key of SCALARS) expect(after[key]).toBeCloseTo(to[key], 6);
  });

  it('maps output level from dBFS, silence to 0', () => {
    expect(levelFromDbfs(-Infinity)).toBe(0);
    expect(levelFromDbfs(-80)).toBe(0);
    expect(levelFromDbfs(-36)).toBeCloseTo(0.5, 5);
    expect(levelFromDbfs(0)).toBe(1);
    expect(levelFromDbfs(Number.NaN)).toBe(0);
  });
});
