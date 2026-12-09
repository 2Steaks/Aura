/**
 * Conductor decisions without an audio context: weighted Scenes, last-two exclusion, dwell and
 * ramp ranges, gradual interpolated changes, determinism by Seed, and a quiet dispose.
 */
import { describe, expect, it } from 'vitest';
import type { ControlClock } from '../clock/control-clock.ts';
import type { LayerId, ParameterId } from '../layers/registry.ts';
import type { ModeDefinition } from '../modes/mode-definition.ts';
import { createRandomSource } from '../random/random-source.ts';
import type { Soundscape } from '../soundscape/soundscape.ts';
import { validateSoundscape } from '../soundscape/validate.ts';
import { createConductor, type ConductorOptions } from './conductor.ts';

const definition: ModeDefinition = {
  id: 'relax',
  name: 'Test Mode',
  character: 'Test.',
  transitionSeconds: 14,
  sceneDwellSeconds: { min: 10, max: 20 },
  sceneRampSeconds: { min: 10, max: 12 },
  maxChangePerMinute: { brightness: 0.12, density: 0.12, swellDb: 1.5 },
  macroDefaults: { intensity: 0.5, movement: 0.5, texture: 0.5 },
  scenes: [
    {
      id: 'one',
      name: 'One',
      weight: 1,
      overrides: {
        layers: {
          levels: { 'harmonic-pad': 0.8 },
          parameters: { 'harmonic-pad.brightness': 0.5 },
        },
      },
    },
    {
      id: 'two',
      name: 'Two',
      weight: 0.9,
      overrides: {
        layers: {
          levels: { 'harmonic-pad': 0.7 },
          parameters: { 'harmonic-pad.brightness': 0.4 },
        },
      },
    },
    {
      id: 'three',
      name: 'Three',
      weight: 0.8,
      overrides: {
        layers: {
          levels: { 'harmonic-pad': 0.65 },
          parameters: { 'harmonic-pad.brightness': 0.6 },
        },
      },
    },
    {
      id: 'four',
      name: 'Four',
      weight: 0.7,
      overrides: {
        layers: {
          levels: { 'harmonic-pad': 0.75 },
          parameters: { 'harmonic-pad.brightness': 0.35 },
        },
      },
    },
  ],
};

const base: Soundscape = validateSoundscape({
  id: 'base',
  layers: {
    levels: {
      'atmospheric-foundation': 0.8,
      'harmonic-pad': 0.6,
      'deep-drone': 0.8,
      'organic-noise': 0.8,
      'environmental-texture': 0.8,
    },
    parameters: { 'harmonic-pad.brightness': 0.3 },
  },
});

interface Harness {
  readonly conductor: ReturnType<typeof createConductor>;
  readonly applied: { id: string; scene: string }[];
  readonly levels: Record<LayerId, number>;
  readonly parameters: Record<ParameterId, number>;
  readonly levelCalls: { at: number; key: LayerId; value: number }[];
  advance(to: number): void;
  now(): number;
}

function harness(seed = 42, startAt?: number): Harness {
  const levels = { ...base.layers.levels };
  const parameters = { ...base.layers.parameters };
  const applied: { id: string; scene: string }[] = [];
  const levelCalls: { at: number; key: LayerId; value: number }[] = [];
  let now = 0;
  let tick: () => void = () => {};
  const clock: ControlClock = {
    every(each) {
      tick = each;
      each();
      return () => {};
    },
    dispose() {},
  };
  const options: ConductorOptions = {
    definition,
    base,
    random: createRandomSource(seed),
    clock,
    now: () => now,
    startAt,
    applySoundscape: (soundscape, scene) => applied.push({ id: soundscape.id, scene: scene.id }),
    setLayerLevel: (key, value) => {
      levels[key] = value;
      levelCalls.push({ at: now, key, value });
    },
    setParameter: (id, value) => {
      parameters[id] = value;
    },
    layerLevels: () => ({ ...levels }),
    parameters: () => ({ ...parameters }),
  };
  return {
    conductor: createConductor(options),
    applied,
    levels,
    parameters,
    levelCalls,
    advance(to) {
      now = to;
      tick();
    },
    now: () => now,
  };
}

describe('createConductor', () => {
  it('starts a Scene and chooses weighted Scenes without repeating the last two', () => {
    const run = harness();
    for (let seconds = 1; seconds <= 240; seconds++) run.advance(seconds);
    expect(run.applied.length).toBeGreaterThan(4);
    for (let index = 2; index < run.applied.length; index++) {
      const scene = run.applied[index]?.scene;
      expect(scene).not.toBe(run.applied[index - 1]?.scene);
      expect(scene).not.toBe(run.applied[index - 2]?.scene);
    }
    expect(new Set(run.applied.map((entry) => entry.scene)).size).toBeGreaterThan(1);
  });

  it('keeps each Scene within the declared dwell and ramp ranges', () => {
    const run = harness();
    for (let seconds = 1; seconds <= 120; seconds++) run.advance(seconds);
    const state = run.conductor.state();
    if (!state) throw new Error('no Scene');
    expect(state.until - state.since).toBeGreaterThanOrEqual(20); // ramp min 10 + dwell min 10
    expect(state.until - state.since).toBeLessThanOrEqual(32); // ramp max 12 + dwell max 20
    expect(state.id).toBe(run.applied.at(-1)?.scene);
  });

  it('waits for its start time, then begins the first Scene anchored there', () => {
    const run = harness(42, 30);
    for (let seconds = 1; seconds < 30; seconds++) run.advance(seconds);
    expect(run.conductor.state()).toBeNull();
    expect(run.applied).toHaveLength(0);
    expect(run.levelCalls).toHaveLength(0);
    run.advance(31);
    expect(run.applied).toHaveLength(1);
    expect(run.conductor.state()?.since).toBe(30);
  });

  it('ramps a level gradually to the Scene target, never in a step', () => {
    const run = harness();
    const firstScene = run.applied[0]?.scene;
    const targets: Record<string, number> = { one: 0.8, two: 0.7, three: 0.65, four: 0.75 };
    const target = firstScene === undefined ? undefined : targets[firstScene];
    expect(target).toBeDefined();
    for (let seconds = 1; seconds <= 15; seconds++) run.advance(seconds);
    const calls = run.levelCalls.filter((call) => call.key === 'harmonic-pad');
    expect(calls.length).toBeGreaterThan(2);
    // Start at 0.6, ramp to the target over at least 10 s, one small step per tick.
    for (let index = 1; index < calls.length; index++) {
      const previous = calls[index - 1]?.value ?? 0.6;
      const value = calls[index]?.value ?? 0;
      expect(Math.abs(value - previous)).toBeLessThan(0.06);
    }
    expect(calls.at(-1)?.value).toBeCloseTo(target ?? 0, 6);
    expect(run.levels['harmonic-pad']).toBeCloseTo(target ?? 0, 6);
  });

  it('makes the same choices for the same Seed and different ones for another Seed', () => {
    const first = harness(7);
    const same = harness(7);
    const other = harness(8);
    for (let seconds = 1; seconds <= 240; seconds++) {
      first.advance(seconds);
      same.advance(seconds);
      other.advance(seconds);
    }
    expect(same.applied.map((entry) => entry.scene)).toEqual(
      first.applied.map((entry) => entry.scene),
    );
    expect(other.applied.map((entry) => entry.scene)).not.toEqual(
      first.applied.map((entry) => entry.scene),
    );
  });

  it('stops changing anything after dispose', () => {
    const run = harness();
    for (let seconds = 1; seconds <= 30; seconds++) run.advance(seconds);
    const callsBefore = run.levelCalls.length;
    run.conductor.dispose();
    for (let seconds = 31; seconds <= 90; seconds++) run.advance(seconds);
    expect(run.levelCalls.length).toBe(callsBefore);
  });
});
