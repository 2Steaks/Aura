/**
 * The contract between the UI tests' recording engine and the real facade: the same scenario
 * through both gives the same snapshot, so a UI test passing against the fake means the same
 * calls would have done the same to the real engine.
 */
import { describe, expect, it } from 'vitest';
import type { Engine, EngineSnapshot } from '../../engine/index.ts';
import { createFakeEngine, createSilentEngine } from './fake-engine.ts';

function scenario(engine: Engine): EngineSnapshot[] {
  const seen: EngineSnapshot[] = [engine.getState()];
  engine.setMode('relax');
  engine.setMacro('intensity', 0.75);
  engine.setMacro('movement', 2);
  engine.setLayerLevel('harmonic-pad', 0.3);
  engine.setParameter('harmonic-pad.brightness', 0.1);
  engine.start();
  seen.push(engine.getState());
  engine.setSleepTimer(1800);
  engine.extendSleepTimer(600);
  seen.push(engine.getState());
  engine.cancelSleepTimer();
  engine.setMode('sleep');
  engine.stop();
  seen.push(engine.getState());
  return seen;
}

/** Fields compared: everything the UI shows or acts on. */
const shown = (snapshot: EngineSnapshot) => ({
  playing: snapshot.playing,
  mode: snapshot.mode,
  preset: snapshot.preset,
  seed: snapshot.seed,
  macros: snapshot.macros,
  appliedMacros: snapshot.appliedMacros,
  layerLevels: snapshot.layerLevels,
  parameters: snapshot.parameters,
  sleepTimer: snapshot.sleepTimer,
  qualityTier: snapshot.qualityTier,
  preferenceBias: snapshot.preferenceBias,
  soundscape: snapshot.soundscape.id,
});

describe('recording engine contract', () => {
  it('reports what the real engine reports for the same calls', () => {
    const fake = createFakeEngine(7);
    const real = createSilentEngine(7);
    expect(scenario(fake).map(shown)).toEqual(scenario(real).map(shown));
    fake.dispose();
    real.dispose();
  });

  it('records each call with its arguments, and pushes snapshot fields', () => {
    const fake = createFakeEngine();
    fake.start();
    fake.setMacro('texture', 0.2);
    expect(fake.calls.map((call) => call.method)).toEqual(['start', 'setMacro']);
    expect(fake.callsTo('setMacro')).toEqual([['texture', 0.2]]);
    fake.push({ playing: false });
    expect(fake.getState().playing).toBe(false);
    fake.push({});
    expect(fake.getState().playing).toBe(true);
    fake.dispose();
  });
});
