/**
 * The personalisation facade (handoff 4, ticket 01), against real IndexedDB with a fixed
 * clock: a new profile is the designed sound, feedback leans its own Mode only, and the lean
 * survives re-creating the facade on the same store.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEUTRAL_PREFERENCE, PREFERENCE_DIMENSIONS } from '../engine/index.ts';
import {
  createIndexedDbStore,
  createPersonalisation,
  TRACER_LEAN_PER_TAP,
  type PersonalisationStore,
} from './index.ts';

/** A database of its own, so tests never touch the app's. */
const TEST_DATABASE = 'aura-personalisation-test';
const NOW = Date.UTC(2026, 10, 28, 12);

describe('personalisation facade', () => {
  let store: PersonalisationStore;

  beforeEach(async () => {
    store = await createIndexedDbStore(TEST_DATABASE);
    await store.deleteAll();
  });
  afterEach(() => store.close());

  it('gives a new profile no bias at all: the designed sound', async () => {
    const personalisation = createPersonalisation({ store, clock: () => NOW });
    expect(await personalisation.bias('sleep')).toEqual(NEUTRAL_PREFERENCE);
  });

  it('turns "less movement" into a negative movement bias for that Mode only', async () => {
    const personalisation = createPersonalisation({ store, clock: () => NOW });
    await personalisation.recordFeedback('sleep', 'movement', -1);
    const sleep = await personalisation.bias('sleep');
    expect(sleep.lean.movement).toBeCloseTo(-TRACER_LEAN_PER_TAP);
    expect({ ...sleep.lean, movement: 0 }).toEqual(NEUTRAL_PREFERENCE.lean);
    expect(await personalisation.bias('deep-focus')).toEqual(NEUTRAL_PREFERENCE);
  });

  it('stays within its bounds on every dimension, however much feedback arrives', async () => {
    const personalisation = createPersonalisation({ store, clock: () => NOW });
    for (const dimension of PREFERENCE_DIMENSIONS) {
      for (let i = 0; i < 30; i++) {
        await personalisation.recordFeedback('relax', dimension, dimension === 'density' ? 1 : -1);
      }
    }
    const { lean, narrowing } = await personalisation.bias('relax');
    for (const dimension of PREFERENCE_DIMENSIONS) {
      expect(Math.abs(lean[dimension])).toBeLessThanOrEqual(1);
      expect(narrowing[dimension]).toBeGreaterThanOrEqual(0);
      expect(narrowing[dimension]).toBeLessThanOrEqual(1);
    }
    expect(lean.movement).toBe(-1);
    expect(lean.density).toBe(1);
  });

  it('keeps the bias when the facade is created again on the same store', async () => {
    await createPersonalisation({ store, clock: () => NOW }).recordFeedback(
      'sleep',
      'movement',
      -1,
    );
    store.close();
    store = await createIndexedDbStore(TEST_DATABASE);
    const again = createPersonalisation({ store, clock: () => NOW });
    expect((await again.bias('sleep')).lean.movement).toBeCloseTo(-TRACER_LEAN_PER_TAP);
  });

  it('is a fold at the clock’s time: feedback stamped later does not count yet', async () => {
    let now = NOW;
    const personalisation = createPersonalisation({ store, clock: () => now });
    now = NOW + 60_000;
    await personalisation.recordFeedback('sleep', 'movement', -1);
    now = NOW;
    expect(await personalisation.bias('sleep')).toEqual(NEUTRAL_PREFERENCE);
  });
});
