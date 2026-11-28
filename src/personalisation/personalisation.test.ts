/**
 * The personalisation facade (handoff 4, ticket 01), against real IndexedDB with a fixed
 * clock: a new profile is the designed sound, feedback leans its own Mode only, and the lean
 * survives re-creating the facade on the same store.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEUTRAL_PREFERENCE } from '../engine/index.ts';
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
    expect(sleep.movement).toBeCloseTo(-TRACER_LEAN_PER_TAP);
    expect({ ...sleep, movement: 0 }).toEqual(NEUTRAL_PREFERENCE);
    expect(await personalisation.bias('deep-focus')).toEqual(NEUTRAL_PREFERENCE);
  });

  it('stays within −1…1 however much feedback arrives', async () => {
    const personalisation = createPersonalisation({ store, clock: () => NOW });
    for (let i = 0; i < 20; i++) await personalisation.recordFeedback('relax', 'movement', -1);
    expect((await personalisation.bias('relax')).movement).toBe(-1);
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
    expect((await again.bias('sleep')).movement).toBeCloseTo(-TRACER_LEAN_PER_TAP);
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
