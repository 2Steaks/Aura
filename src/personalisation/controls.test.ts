/**
 * Learning controls and reset (personalisation, handoff 4, ticket 09), through the facade:
 * real IndexedDB where a test checks that storage is empty, a fixed clock throughout.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEngine, NEUTRAL_PREFERENCE } from '../engine/index.ts';
import { offlineContext } from '../testing/render-harness.ts';
import {
  createIndexedDbStore,
  createMemoryStore,
  createPersonalisation,
  DEFAULT_SETTINGS,
  LONG_SESSION_MS,
  type PersonalisationStore,
} from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);

function facade(store: PersonalisationStore = createMemoryStore()) {
  const clock = { now: NOW };
  return {
    store,
    clock,
    personalisation: createPersonalisation({ store, clock: () => clock.now }),
  };
}

const lowMovement = () => {
  const engine = createEngine({ context: offlineContext(1) });
  engine.setMode('sleep');
  engine.setMacro('movement', 0.2);
  return engine.getState();
};

describe('learning controls', () => {
  it('start with learning on and personalisation applied', async () => {
    expect(await facade().personalisation.settings()).toEqual(DEFAULT_SETTINGS);
  });

  it('learning off: new signals are not recorded, sessions still are, the bias still plays', async () => {
    const { clock, personalisation } = facade();
    for (let i = 0; i < 4; i++) await personalisation.recordFeedback('sleep', 'movement', -1);
    const before = await personalisation.bias('sleep');
    await personalisation.setLearning(false);
    const { id, bias } = await personalisation.startSession('sleep');
    expect(bias).toEqual(before);
    await personalisation.recordFeedback('sleep', 'movement', 1, id);
    await personalisation.recordAdjustment('sleep', 'brightness', 1, id);
    await personalisation.rate(lowMovement(), false, id);
    await personalisation.recordTextureDistracting('sleep', 'air', id);
    await personalisation.addFavourite(lowMovement());
    clock.now += LONG_SESSION_MS * 2;
    await personalisation.endSession(id, 'user-stop');
    // Recorded in history, learned from not at all.
    expect((await personalisation.history()).map((each) => each.id)).toEqual([id]);
    expect((await personalisation.favourites()).length).toBe(1);
    const without = facade();
    for (let i = 0; i < 4; i++)
      await without.personalisation.recordFeedback('sleep', 'movement', -1);
    without.clock.now = clock.now;
    expect(await personalisation.preference('sleep')).toEqual(
      await without.personalisation.preference('sleep'),
    );
    expect((await personalisation.textures('sleep')).air.weight).toBe(1);
  });

  it('personalisation off: the designed sound plays, and the profile is kept', async () => {
    const { personalisation } = facade();
    for (let i = 0; i < 4; i++) await personalisation.recordFeedback('relax', 'brightness', -1);
    const learned = await personalisation.preference('relax');
    await personalisation.setApplied(false);
    expect(await personalisation.bias('relax')).toEqual(NEUTRAL_PREFERENCE);
    expect((await personalisation.startSession('relax')).bias).toEqual(NEUTRAL_PREFERENCE);
    expect(await personalisation.preference('relax')).toEqual(learned);
    await personalisation.setApplied(true);
    expect((await personalisation.bias('relax')).lean.brightness).toBeLessThan(0);
  });

  it('"don’t learn from this session" leaves out that session’s signals', async () => {
    const { clock, personalisation } = facade();
    await personalisation.recordFeedback('creative', 'density', 1);
    const { id } = await personalisation.startSession('creative');
    for (let i = 0; i < 5; i++) await personalisation.recordFeedback('creative', 'density', -1, id);
    clock.now += LONG_SESSION_MS * 2;
    await personalisation.endSession(id, 'user-stop');
    await personalisation.excludeSession(id);
    const { density } = await personalisation.preference('creative');
    expect(density.lean).toBeGreaterThan(0);
    expect(density.evidence).toBeCloseTo(1, 1);
    // Still in the history.
    expect((await personalisation.history())[0]).toMatchObject({ id, feedbackCount: 5 });
  });
});

describe('reset', () => {
  let store: PersonalisationStore;
  beforeEach(async () => {
    store = await createIndexedDbStore('aura-personalisation-test');
    await store.deleteAll();
  });
  afterEach(() => store.close());

  it('reset Mode deletes that Mode’s data and leaves the others untouched', async () => {
    const { personalisation } = facade(store);
    for (const mode of ['sleep', 'relax'] as const) {
      await personalisation.recordFeedback(mode, 'movement', -1);
      const { id } = await personalisation.startSession(mode);
      await personalisation.endSession(id, 'user-stop');
    }
    await personalisation.addFavourite(lowMovement());
    const relax = await personalisation.preference('relax');
    await personalisation.resetMode('sleep');
    expect((await store.events()).every((event) => event.mode !== 'sleep')).toBe(true);
    expect((await store.sessions()).map(({ mode }) => mode)).toEqual(['relax']);
    expect(await store.favourites()).toEqual([]);
    expect((await personalisation.preference('sleep')).movement.evidence).toBe(0);
    // Relax's own evidence is untouched (only the carry-over from Sleep is gone).
    expect((await personalisation.preference('relax')).movement.evidence).toBe(
      relax.movement.evidence,
    );
    expect((await store.events()).filter(({ mode }) => mode === 'relax').length).toBe(1);
  });

  it('reset all empties every store, settings included, and the bias is the designed sound', async () => {
    const { personalisation } = facade(store);
    await personalisation.recordFeedback('deep-focus', 'intensity', 1);
    const { id } = await personalisation.startSession('deep-focus');
    await personalisation.endSession(id, 'user-stop');
    await personalisation.addFavourite(lowMovement());
    await personalisation.setTextureBanned('deep-focus', 'glint', true);
    await personalisation.setLearning(false);
    await personalisation.resetAll();
    expect(await store.events()).toEqual([]);
    expect(await store.sessions()).toEqual([]);
    expect(await store.favourites()).toEqual([]);
    expect(await store.settings()).toEqual(DEFAULT_SETTINGS);
    for (const mode of ['deep-focus', 'creative', 'relax', 'sleep'] as const) {
      expect(await personalisation.bias(mode)).toEqual(NEUTRAL_PREFERENCE);
    }
  });
});

describe('influence strength (handoff 5)', () => {
  it('scales the lean and narrowing, keeps bans, and is clamped and kept', async () => {
    const { personalisation } = facade();
    for (let i = 0; i < 10; i++) await personalisation.recordFeedback('relax', 'movement', -1);
    for (let i = 0; i < 20; i++) await personalisation.recordTextureDistracting('relax', 'glint');
    await personalisation.setTextureBanned('relax', 'grain', true);
    const full = await personalisation.bias('relax');
    await personalisation.setStrength(0.5);
    const half = await personalisation.bias('relax');
    expect(half.lean.movement).toBeCloseTo(full.lean.movement * 0.5, 9);
    expect(half.narrowing.movement).toBeCloseTo(full.narrowing.movement * 0.5, 9);
    const fullGlint = full.textures?.glint ?? 1;
    expect(fullGlint).toBeLessThan(1);
    expect(half.textures?.glint).toBeCloseTo(1 + (fullGlint - 1) * 0.5, 9);
    expect(half.textures?.grain).toBe(0);
    // The profile itself is unchanged: strength is how it's applied, not what was learned.
    expect((await personalisation.preference('relax')).movement.lean).toBeLessThan(0);

    await personalisation.setStrength(0);
    expect((await personalisation.settings()).strength).toBe(0.25);
    await personalisation.setStrength(7);
    expect((await personalisation.settings()).strength).toBe(1);
    await personalisation.setStrength(Number.NaN);
    expect((await personalisation.settings()).strength).toBe(1);
    expect(await personalisation.bias('relax')).toEqual(full);
  });

  it('survives export and import', async () => {
    const { personalisation } = facade();
    await personalisation.setStrength(0.4);
    const text = JSON.stringify(await personalisation.exportData());
    await personalisation.resetAll();
    expect((await personalisation.settings()).strength).toBe(1);
    await personalisation.importData(text);
    expect((await personalisation.settings()).strength).toBe(0.4);
  });
});

describe('reset with a scope (handoff 6)', () => {
  it('profile only: forgets what was learned, keeps history and favourites', async () => {
    const { personalisation, clock } = facade();
    const { id } = await personalisation.startSession('sleep');
    for (let i = 0; i < 6; i++) await personalisation.recordFeedback('sleep', 'movement', -1, id);
    await personalisation.setTextureBanned('sleep', 'glint', true);
    clock.now += LONG_SESSION_MS * 2;
    await personalisation.endSession(id, 'user-stop');
    await personalisation.addFavourite(lowMovement());
    await personalisation.setStrength(0.5);
    expect((await personalisation.preference('sleep')).movement.lean).toBeLessThan(0);

    await personalisation.resetProfile();
    // Everything learned is gone: the designed sound, every dimension and texture.
    expect(await personalisation.bias('sleep')).toEqual(NEUTRAL_PREFERENCE);
    expect((await personalisation.textures('sleep')).glint.banned).toBe(false);
    expect(await personalisation.anchors('sleep')).toEqual([]);
    // History, favourites and the settings stay.
    expect(await personalisation.history()).toHaveLength(1);
    expect(await personalisation.favourites()).toHaveLength(1);
    expect((await personalisation.settings()).strength).toBe(0.5);
    // And they stay out of the profile from now on.
    expect((await personalisation.preference('sleep')).movement.evidence).toBe(0);
  });

  it('everything: every store is empty', async () => {
    const { personalisation, store } = facade();
    await personalisation.addFavourite(lowMovement());
    await personalisation.recordFeedback('sleep', 'movement', -1);
    await store.putPreferences({ volume: 0.2 });
    await personalisation.resetAll();
    expect(await store.events()).toEqual([]);
    expect(await store.sessions()).toEqual([]);
    expect(await store.favourites()).toEqual([]);
    expect(await store.preferences()).toBeUndefined();
    expect(await personalisation.settings()).toEqual(DEFAULT_SETTINGS);
  });
});
