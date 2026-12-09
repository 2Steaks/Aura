/**
 * Export and import (personalisation, handoff 4, ticket 10), through the facade on real
 * IndexedDB: a round trip gives back exactly the same profile, every kind of bad file is
 * refused with the data untouched, and a failure partway through changes nothing.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEngine, MODE_IDS } from '../engine/index.ts';
import { offlineContext } from '../testing/render-harness.ts';
import {
  createIndexedDbStore,
  createPersonalisation,
  EXPORT_FORMAT,
  LONG_SESSION_MS,
  SCHEMA_VERSION,
  type Personalisation,
  type PersonalisationStore,
} from './index.ts';

const NOW = Date.UTC(2026, 10, 28, 12);

const lowMovement = () => {
  const engine = createEngine({ context: offlineContext(1) });
  engine.setMode('relax');
  engine.setMacro('movement', 0.2);
  return engine.getState();
};

/** A profile using every kind of record. */
async function rich(personalisation: Personalisation, clock: { now: number }) {
  for (let i = 0; i < 3; i++) await personalisation.recordFeedback('sleep', 'movement', -1);
  const { id } = await personalisation.startSession('relax');
  await personalisation.recordAdjustment('relax', 'brightness', 1, id);
  await personalisation.rate(lowMovement(), true, id);
  await personalisation.recordTextureDistracting('relax', 'glint', id);
  clock.now += LONG_SESSION_MS * 2;
  await personalisation.endSession(id, 'user-stop');
  await personalisation.addFavourite(lowMovement());
  await personalisation.setTextureBanned('deep-focus', 'air', true);
  await personalisation.undo('sleep', 'brightness');
  await personalisation.setLocked('deep-focus', 'density', true);
  await personalisation.setLearning(false);
}

/** Everything a listener can see, for every Mode. */
async function observable(personalisation: Personalisation) {
  const modes = [];
  for (const mode of MODE_IDS) {
    modes.push({
      bias: await personalisation.bias(mode),
      profile: await personalisation.profile(mode),
      textures: await personalisation.textures(mode),
      anchors: await personalisation.anchors(mode),
    });
  }
  return {
    modes,
    history: await personalisation.history(),
    favourites: await personalisation.favourites(),
    settings: await personalisation.settings(),
  };
}

describe('export and import', () => {
  let store: PersonalisationStore;
  const clock = { now: NOW };
  let personalisation: Personalisation;

  beforeEach(async () => {
    store = await createIndexedDbStore('aura-personalisation-test');
    await store.deleteAll();
    clock.now = NOW;
    personalisation = createPersonalisation({ store, clock: () => clock.now, appVersion: '1.2.3' });
  });
  afterEach(() => store.close());

  it('exports one readable document with everything, and the profile for reading', async () => {
    await rich(personalisation, clock);
    const exported = await personalisation.exportData();
    expect(exported).toMatchObject({
      format: EXPORT_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: clock.now,
      appVersion: '1.2.3',
      settings: { learning: false, applied: true },
    });
    expect(exported.events.length).toBeGreaterThan(5);
    expect(exported.sessions).toHaveLength(1);
    expect(exported.favourites).toHaveLength(1);
    expect(exported.profile.sleep?.[1]).toMatch(/^Less movement in Sleep/);
  });

  it('export → reset → import gives back exactly the same profile, history and favourites', async () => {
    await rich(personalisation, clock);
    const before = await observable(personalisation);
    const file = JSON.stringify(await personalisation.exportData());
    await personalisation.resetAll();
    expect((await observable(personalisation)).history).toEqual([]);
    const result = await personalisation.importData(file);
    expect(result.ok).toBe(true);
    expect(await observable(personalisation)).toEqual(before);
  });

  it('ignores the profile in the file: it is recomputed from the events', async () => {
    await rich(personalisation, clock);
    const before = await personalisation.profile('sleep');
    const document = await personalisation.exportData();
    const edited = { ...document, profile: { sleep: ['Brighter sound in Sleep (edited)'] } };
    await personalisation.importData(JSON.stringify(edited));
    expect(await personalisation.profile('sleep')).toEqual(before);
  });

  it('loads an older file with the removed Creative Mode in it, leaving that Mode out', async () => {
    await rich(personalisation, clock);
    const good = await personalisation.exportData();
    const [event] = good.events;
    const [session] = good.sessions;
    const [favourite] = good.favourites;
    const older = {
      ...good,
      events: [...good.events, { ...event, id: 999, mode: 'creative' }],
      sessions: [...good.sessions, { ...session, id: 'creative-session', mode: 'creative' }],
      favourites: [
        ...good.favourites,
        { ...favourite, id: 'creative-favourite', mode: 'creative' },
      ],
    };
    const check = personalisation.checkImport(JSON.stringify(older));
    expect(check).toMatchObject({
      ok: true,
      summary: {
        events: good.events.length,
        sessions: good.sessions.length,
        favourites: good.favourites.length,
      },
    });
  });

  it('moves the old ADHD Preset’s records to the ADHD Mode in an older file', async () => {
    await rich(personalisation, clock);
    const good = await personalisation.exportData();
    const [favourite] = good.favourites;
    const older = {
      ...good,
      favourites: [{ ...favourite, mode: 'deep-focus', preset: 'deep-focus.adhd' }],
    };
    const check = personalisation.checkImport(JSON.stringify(older));
    expect(check.ok && check.data.favourites[0]).toMatchObject({
      mode: 'adhd',
      preset: 'adhd.flagship',
    });
  });

  it('refuses every kind of bad file with a clear reason, and changes nothing', async () => {
    await rich(personalisation, clock);
    const good = await personalisation.exportData();
    const file = JSON.stringify(good);
    const before = await observable(personalisation);
    const rating = good.events.find((event) => event.type === 'rating');
    if (!rating || rating.type !== 'rating') throw new Error('The rich profile lost its rating.');
    const unknownTexture = {
      ...rating,
      fingerprint: { ...rating.fingerprint, textures: { 'unknown-texture': 0.5 } },
    };
    const bad: [string, string, RegExp][] = [
      ['not JSON', 'hello', /not valid JSON/],
      ['truncated', file.slice(0, Math.floor(file.length / 2)), /not valid JSON/],
      ['another format', JSON.stringify({ ...good, format: 'something-else' }), /isn't AURA/],
      ['newer', JSON.stringify({ ...good, schemaVersion: SCHEMA_VERSION + 1 }), /newer version/],
      ['no version', JSON.stringify({ ...good, schemaVersion: undefined }), /version is missing/],
      ['no events', JSON.stringify({ ...good, events: undefined }), /events are missing/],
      [
        'a bad record',
        JSON.stringify({ ...good, events: [...good.events, { ...good.events[0], mode: 'disco' }] }),
        /unknown Mode/,
      ],
      [
        'a bad favourite',
        JSON.stringify({
          ...good,
          favourites: [{ ...good.favourites[0], macros: { intensity: 7 } }],
        }),
        /favourite 1 macro/,
      ],
      [
        'an unknown texture',
        JSON.stringify({
          ...good,
          events: good.events.map((event) => (event.id === rating.id ? unknownTexture : event)),
        }),
        /unknown texture/,
      ],
    ];
    for (const [name, text, reason] of bad) {
      expect(personalisation.checkImport(text), name).toMatchObject({ ok: false });
      const result = await personalisation.importData(text);
      expect(result.ok, name).toBe(false);
      if (!result.ok) expect(result.error, name).toMatch(reason);
      expect(await observable(personalisation), name).toEqual(before);
    }
  });

  it('a failure partway through the import leaves the data from before intact', async () => {
    await rich(personalisation, clock);
    const good = await personalisation.exportData();
    const before = await observable(personalisation);
    // Passes the checks, but the store refuses the second record with the same id midway.
    const first = good.events[0];
    const clash = { ...good, events: [...good.events, { ...first }] };
    const result = await personalisation.importData(JSON.stringify(clash));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatch(/nothing was changed/);
    expect(await observable(personalisation)).toEqual(before);
  });

  it('checks a file and summarises it before anything changes', async () => {
    await rich(personalisation, clock);
    const file = JSON.stringify(await personalisation.exportData());
    await personalisation.resetAll();
    const check = personalisation.checkImport(file);
    expect(check).toMatchObject({ ok: true, summary: { sessions: 1, favourites: 1, ratings: 1 } });
    expect(await personalisation.history()).toEqual([]);
  });
});
