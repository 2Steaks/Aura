/**
 * The Local Store contract (handoff 6, local-first tickets 01–02): one suite, run against the
 * IndexedDB implementation (real IndexedDB, a fresh database per test) and the in-memory one,
 * plus what only IndexedDB can show: surviving a reopen, the migration log, upgrading a
 * database from before, never blocking another tab's upgrade, the fallback, and typed errors.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  createIndexedDbStore,
  createMemoryStore,
  DATABASE_VERSION,
  openLocalStore,
  StorageError,
  type PersonalisationStore,
} from './index.ts';

let opened: PersonalisationStore[] = [];
let names: string[] = [];
let counter = 0;

function uniqueName(): string {
  const name = `aura-local-store-test-${Date.now()}-${counter++}`;
  names.push(name);
  return name;
}

afterEach(async () => {
  for (const store of opened) store.close();
  await Promise.all(
    names.map(
      (name) =>
        new Promise<void>((resolve) => {
          const deleting = indexedDB.deleteDatabase(name);
          deleting.onsuccess = deleting.onerror = deleting.onblocked = () => resolve();
        }),
    ),
  );
  opened = [];
  names = [];
});

const IMPLEMENTATIONS: Record<string, () => Promise<PersonalisationStore>> = {
  indexeddb: async () => {
    const store = await createIndexedDbStore(uniqueName());
    opened.push(store);
    return store;
  },
  memory: () => Promise.resolve(createMemoryStore()),
};

for (const [implementation, make] of Object.entries(IMPLEMENTATIONS)) {
  describe(`Local Store contract (${implementation})`, () => {
    it('round-trips the interface preferences', async () => {
      const store = await make();
      expect(await store.preferences()).toBeUndefined();
      const preferences = { volume: 0.4, mode: 'relax', macros: { relax: { movement: 0.2 } } };
      await store.putPreferences(preferences);
      expect(await store.preferences()).toEqual(preferences);
    });

    it('reports its implementation and schema', async () => {
      const status = await (await make()).status();
      expect(status.implementation).toBe(implementation);
      expect(status.schemaVersion).toBe(DATABASE_VERSION);
    });

    it('delete-all empties preferences too; import leaves them', async () => {
      const store = await make();
      await store.putPreferences({ volume: 0.3 });
      await store.replaceAll({
        settings: { learning: true, applied: true },
        events: [],
        sessions: [],
        favourites: [],
      });
      expect(await store.preferences()).toEqual({ volume: 0.3 });
      await store.deleteAll();
      expect(await store.preferences()).toBeUndefined();
    });
  });
}

describe('Local Store on IndexedDB', () => {
  it('preferences survive closing and reopening', async () => {
    const name = uniqueName();
    const first = await createIndexedDbStore(name);
    await first.putPreferences({ volume: 0.55 });
    first.close();
    const second = await createIndexedDbStore(name);
    opened.push(second);
    expect(await second.preferences()).toEqual({ volume: 0.55 });
  });

  it('logs each migration; a fresh database records one from nothing', async () => {
    const store = await createIndexedDbStore(uniqueName());
    opened.push(store);
    const { migrations } = await store.status();
    expect(migrations).toHaveLength(1);
    expect(migrations[0]).toMatchObject({ from: 0, to: DATABASE_VERSION });
  });

  it('upgrades a database from before, keeping its data and logging the step', async () => {
    const name = uniqueName();
    // A version-4 database, as personalisation ticket 09 left it, with an event in it.
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(name, 4);
      open.onupgradeneeded = () => {
        const db = open.result;
        db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        db.createObjectStore('sessions', { keyPath: 'id' });
        db.createObjectStore('favourites', { keyPath: 'id' });
        db.createObjectStore('settings');
      };
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction('events', 'readwrite');
        transaction
          .objectStore('events')
          .add({ type: 'directional', mode: 'sleep', dimension: 'movement', direction: -1, at: 1 });
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
      };
      open.onerror = () => reject(open.error);
    });
    const store = await createIndexedDbStore(name);
    opened.push(store);
    expect(await store.events()).toHaveLength(1);
    const { migrations, schemaVersion } = await store.status();
    expect(schemaVersion).toBe(DATABASE_VERSION);
    expect(migrations).toEqual([expect.objectContaining({ from: 4, to: DATABASE_VERSION })]);
  });

  it('drops the removed Creative Mode’s records on upgrade, keeping the rest', async () => {
    const name = uniqueName();
    // A version-5 database from before Creative was removed (ADR 0023).
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(name, 5);
      open.onupgradeneeded = () => {
        const db = open.result;
        for (const each of ['sessions', 'favourites'])
          db.createObjectStore(each, { keyPath: 'id' });
        db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        for (const each of ['settings', 'preferences', 'meta']) db.createObjectStore(each);
      };
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction(['events', 'sessions', 'favourites'], 'readwrite');
        const events = transaction.objectStore('events');
        events.add({ type: 'mode-selected', mode: 'creative', at: 1 });
        events.add({ type: 'mode-selected', mode: 'relax', at: 2 });
        transaction.objectStore('sessions').add({ id: 'gone', mode: 'creative', startedAt: 1 });
        transaction.objectStore('sessions').add({ id: 'kept', mode: 'sleep', startedAt: 2 });
        transaction.objectStore('favourites').add({ id: 'gone', mode: 'creative', savedAt: 1 });
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
      };
      open.onerror = () => reject(open.error);
    });
    const store = await createIndexedDbStore(name);
    opened.push(store);
    expect((await store.events()).map((each) => each.mode)).toEqual(['relax']);
    expect((await store.sessions()).map((each) => each.id)).toEqual(['kept']);
    expect(await store.favourites()).toEqual([]);
  });

  it('moves the old ADHD Preset’s records to the ADHD Mode on upgrade', async () => {
    const name = uniqueName();
    // A version-6 database from when ADHD was a Deep Focus Preset (ticket 04).
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open(name, 6);
      open.onupgradeneeded = () => {
        const db = open.result;
        for (const each of ['sessions', 'favourites'])
          db.createObjectStore(each, { keyPath: 'id' });
        db.createObjectStore('events', { keyPath: 'id', autoIncrement: true });
        for (const each of ['settings', 'preferences', 'meta']) db.createObjectStore(each);
      };
      open.onsuccess = () => {
        const db = open.result;
        const transaction = db.transaction(['events', 'sessions', 'favourites'], 'readwrite');
        const events = transaction.objectStore('events');
        events.add({ type: 'mode-selected', mode: 'deep-focus', preset: 'deep-focus.adhd', at: 1 });
        events.add({
          type: 'mode-selected',
          mode: 'deep-focus',
          preset: 'deep-focus.flagship',
          at: 2,
        });
        transaction
          .objectStore('sessions')
          .add({ id: 'adhd', mode: 'deep-focus', preset: 'deep-focus.adhd', startedAt: 1 });
        transaction
          .objectStore('favourites')
          .add({ id: 'adhd', mode: 'deep-focus', preset: 'deep-focus.adhd', savedAt: 1 });
        transaction.oncomplete = () => {
          db.close();
          resolve();
        };
      };
      open.onerror = () => reject(open.error);
    });
    const store = await createIndexedDbStore(name);
    opened.push(store);
    const pairs = (records: readonly { mode: string; preset?: string | null }[]) =>
      records.map(({ mode, preset }) => [mode, preset]);
    expect(pairs(await store.events())).toEqual([
      ['adhd', 'adhd.flagship'],
      ['deep-focus', 'deep-focus.flagship'],
    ]);
    expect(pairs(await store.sessions())).toEqual([['adhd', 'adhd.flagship']]);
    expect(pairs(await store.favourites())).toEqual([['adhd', 'adhd.flagship']]);
  });

  it('steps aside for another tab’s upgrade, then says why it can’t save', async () => {
    const name = uniqueName();
    const store = await createIndexedDbStore(name);
    opened.push(store);
    // Another tab opens a newer version: it must not be blocked by this connection.
    const upgraded = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open(name, DATABASE_VERSION + 1);
      open.onblocked = () => reject(new Error('blocked'));
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error);
    });
    upgraded.close();
    const error = await store.putPreferences({ volume: 1 }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StorageError);
    expect((error as StorageError).kind).toBe('closed');
  });

  it('a failed write is a typed error, and applies nothing', async () => {
    const store = await createIndexedDbStore(uniqueName());
    opened.push(store);
    await store.append({ type: 'mode-selected', mode: 'relax', at: 1 });
    const event = { type: 'mode-selected' as const, mode: 'relax' as const, at: 2, id: 9 };
    const error = await store
      .replaceAll({
        settings: { learning: true, applied: true },
        events: [event, event],
        sessions: [],
        favourites: [],
      })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(StorageError);
    expect((error as StorageError).kind).toBe('failed');
    expect(await store.events()).toHaveLength(1);
  });

  it('falls back to memory where IndexedDB can’t be opened, and says so', async () => {
    const refusing = {
      open: () => {
        throw new DOMException(
          'The user denied permission to access the database.',
          'SecurityError',
        );
      },
    } as unknown as IDBFactory;
    const store = await openLocalStore(uniqueName(), refusing);
    expect((await store.status()).implementation).toBe('memory');
    await store.putPreferences({ volume: 0.2 });
    expect(await store.preferences()).toEqual({ volume: 0.2 });
    expect((await (await openLocalStore(uniqueName(), null)).status()).implementation).toBe(
      'memory',
    );
  });
});
