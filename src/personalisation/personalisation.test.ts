/**
 * The personalisation facade (handoff 4, tickets 01–03), with a fixed clock: against real
 * IndexedDB for persistence, and an in-memory store with the same contract where a test
 * needs thousands of events. Tests assert only on public outputs (bias and preference).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NEUTRAL_PREFERENCE, PREFERENCE_DIMENSIONS } from '../engine/index.ts';
import {
  createIndexedDbStore,
  createMemoryStore,
  createPersonalisation,
  DIMENSION_CAP,
  HALF_LIFE_MS,
  type PersonalisationStore,
} from './index.ts';

/** A database of its own, so tests never touch the app's. */
const TEST_DATABASE = 'aura-personalisation-test';
const NOW = Date.UTC(2026, 10, 28, 12);
const DAY = 24 * 60 * 60 * 1000;

/** A facade on `store` whose clock a test can move. */
function facade(store: PersonalisationStore, start = NOW) {
  const clock = { now: start };
  return { clock, personalisation: createPersonalisation({ store, clock: () => clock.now }) };
}

describe('personalisation facade, on IndexedDB', () => {
  let store: PersonalisationStore;

  beforeEach(async () => {
    store = await createIndexedDbStore(TEST_DATABASE);
    await store.deleteAll();
  });
  afterEach(() => store.close());

  it('gives a new profile no bias at all: the designed sound', async () => {
    expect(await facade(store).personalisation.bias('sleep')).toEqual(NEUTRAL_PREFERENCE);
  });

  it('turns "less movement" into a negative movement lean for that Mode', async () => {
    const { personalisation } = facade(store);
    await personalisation.recordFeedback('sleep', 'movement', -1);
    const sleep = await personalisation.bias('sleep');
    expect(sleep.lean.movement).toBeLessThan(0);
    expect({ ...sleep.lean, movement: 0 }).toEqual(NEUTRAL_PREFERENCE.lean);
  });

  it('keeps the profile when the facade is created again on the same store', async () => {
    await facade(store).personalisation.recordFeedback('sleep', 'movement', -1);
    const before = await facade(store).personalisation.bias('sleep');
    store.close();
    store = await createIndexedDbStore(TEST_DATABASE);
    expect(await facade(store).personalisation.bias('sleep')).toEqual(before);
  });
});

describe('evidence model', () => {
  it('a single tap barely moves anything', async () => {
    const { personalisation } = facade(createMemoryStore());
    await personalisation.recordFeedback('relax', 'brightness', 1);
    const { lean, confidence } = (await personalisation.preference('relax')).brightness;
    expect(lean).toBeGreaterThan(0);
    expect(lean).toBeLessThan(0.25);
    expect(confidence).toBeLessThan(0.25);
  });

  it('repeated evidence builds up monotonically towards the cap, never past it', async () => {
    const { personalisation } = facade(createMemoryStore());
    const leans: number[] = [];
    for (let i = 0; i < 20; i++) {
      await personalisation.recordFeedback('relax', 'movement', -1);
      leans.push((await personalisation.bias('relax')).lean.movement);
    }
    for (let i = 1; i < leans.length; i++) expect(leans[i]).toBeLessThan(leans[i - 1] ?? 0);
    expect(leans.at(-1)).toBeLessThan(-0.9);
    expect(leans.at(-1)).toBeGreaterThanOrEqual(-DIMENSION_CAP.movement);
  });

  it('fades over simulated weeks: half its weight per half-life', async () => {
    const { clock, personalisation } = facade(createMemoryStore());
    for (let i = 0; i < 5; i++) await personalisation.recordFeedback('sleep', 'movement', -1);
    const fresh = (await personalisation.preference('sleep')).movement;
    clock.now += HALF_LIFE_MS;
    const later = (await personalisation.preference('sleep')).movement;
    clock.now += 20 * HALF_LIFE_MS;
    const forgotten = (await personalisation.preference('sleep')).movement;
    expect(later.evidence).toBeCloseTo(fresh.evidence / 2, 6);
    expect(Math.abs(later.lean)).toBeLessThan(Math.abs(fresh.lean));
    expect(Math.abs(forgotten.lean)).toBeLessThan(0.001);
  });

  it('alternating contradictory feedback lowers confidence and keeps the lean near zero', async () => {
    const { clock, personalisation } = facade(createMemoryStore());
    for (let i = 0; i < 4; i++) await personalisation.recordFeedback('creative', 'density', 1);
    const sure = (await personalisation.preference('creative')).density;
    for (let i = 0; i < 4; i++) {
      clock.now += DAY / 24;
      await personalisation.recordFeedback('creative', 'density', -1);
    }
    const unsure = (await personalisation.preference('creative')).density;
    expect(unsure.confidence).toBeLessThan(sure.confidence / 3);
    expect(Math.abs(unsure.lean)).toBeLessThan(0.1);
    expect(unsure.evidence).toBeGreaterThan(sure.evidence);
  });

  it('feedback in one Mode leans the others only a little, the same way', async () => {
    const { personalisation } = facade(createMemoryStore());
    for (let i = 0; i < 8; i++) await personalisation.recordFeedback('sleep', 'brightness', -1);
    const sleep = (await personalisation.bias('sleep')).lean.brightness;
    for (const mode of ['deep-focus', 'creative', 'relax'] as const) {
      const other = (await personalisation.bias(mode)).lean.brightness;
      expect(other).toBeLessThan(0);
      expect(Math.abs(other)).toBeLessThan(Math.abs(sleep) / 2);
    }
  });

  it('a flood of 10,000 identical events never exceeds the cap', async () => {
    const { personalisation } = facade(createMemoryStore());
    for (let i = 0; i < 10_000; i++)
      await personalisation.recordFeedback('deep-focus', 'intensity', 1);
    const { lean, narrowing } = await personalisation.bias('deep-focus');
    for (const dimension of PREFERENCE_DIMENSIONS) {
      expect(Math.abs(lean[dimension])).toBeLessThanOrEqual(DIMENSION_CAP[dimension]);
      expect(narrowing[dimension]).toBeGreaterThanOrEqual(0);
      expect(narrowing[dimension]).toBeLessThanOrEqual(1);
    }
    expect(lean.intensity).toBeGreaterThan(0.99);
  });

  it('the same log and clock give an identical result; later events don’t count yet', async () => {
    const store = createMemoryStore();
    const { clock, personalisation } = facade(store);
    await personalisation.recordFeedback('relax', 'movement', -1);
    clock.now += DAY;
    await personalisation.recordFeedback('relax', 'brightness', 1);
    const once = await personalisation.preference('relax');
    expect(await facade(store, clock.now).personalisation.preference('relax')).toEqual(once);
    // As of a moment before the second tap, only the first counts.
    const earlier = await facade(store, NOW + DAY / 2).personalisation.preference('relax');
    expect(earlier.brightness.evidence).toBe(0);
    expect(earlier.movement.evidence).toBeGreaterThan(0);
  });
});
