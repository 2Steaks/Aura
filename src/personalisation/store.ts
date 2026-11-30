/**
 * The Local Store (handoffs 4 and 6): the only code that touches IndexedDB. The port is small on
 * purpose: the profile is derived from the event log, so the store appends, reads and deletes;
 * it also keeps the interface's preferences, a schema and migration log, and reports its own
 * status. `openLocalStore` falls back to the in-memory implementation, with the same contract,
 * where IndexedDB is unavailable (some private windows), and says so in its status.
 */
import { isRetiredMode, withMovedPreset, type ModeId } from '../engine/index.ts';
import {
  DEFAULT_SETTINGS,
  type PersonalisationEvent,
  type PersonalisationSettings,
  type SessionRecord,
  type StoredEvent,
} from './events.ts';
import type { Favourite } from './favourites.ts';

/** Everything the store holds. */
export interface StoredData {
  readonly settings: PersonalisationSettings;
  readonly events: readonly StoredEvent[];
  readonly sessions: readonly SessionRecord[];
  readonly favourites: readonly Favourite[];
}

export interface PersonalisationStore {
  /** Store an event; resolves once it is durable. */
  append(event: PersonalisationEvent): Promise<void>;
  /** Every stored event, oldest first. */
  events(): Promise<readonly StoredEvent[]>;
  /** Write a session record, replacing any with the same id. */
  putSession(session: SessionRecord): Promise<void>;
  /** Every session record, oldest first. */
  sessions(): Promise<readonly SessionRecord[]>;
  /** Delete a session and every event recorded in it, together. */
  deleteSession(id: string): Promise<void>;
  /** Save a favourite, replacing any with the same id. */
  putFavourite(favourite: Favourite): Promise<void>;
  /** Every favourite, oldest first. */
  favourites(): Promise<readonly Favourite[]>;
  deleteFavourite(id: string): Promise<void>;
  /** The learning controls (defaults when never set). */
  settings(): Promise<PersonalisationSettings>;
  putSettings(settings: PersonalisationSettings): Promise<void>;
  /** Delete one Mode's events, sessions and favourites, together. */
  deleteMode(mode: ModeId): Promise<void>;
  /** Delete every event, session, favourite and setting. */
  deleteAll(): Promise<void>;
  /**
   * Replace everything with `data`, atomically: if anything fails, nothing changes (import,
   * ticket 10). Events keep their ids, so their order in the log is preserved.
   */
  replaceAll(data: StoredData): Promise<void>;
  /** The interface's preferences as last saved (handoff 6), or undefined if never. */
  preferences(): Promise<unknown>;
  putPreferences(preferences: unknown): Promise<void>;
  /** Which implementation, which schema, and what the browser says about space and keeping. */
  status(): Promise<StoreStatus>;
  /** Ask the browser to keep this data rather than evict it; resolves with whether it will. */
  requestPersistence(): Promise<boolean>;
  /** Close the connection (tests, and before deleting the database). */
  close(): void;
}

export interface StoreStatus {
  /** `memory`: IndexedDB is unavailable, and nothing outlives this page. */
  readonly implementation: 'indexeddb' | 'memory';
  readonly schemaVersion: number;
  /** Migrations applied to this database, oldest first. */
  readonly migrations: readonly MigrationRecord[];
  /** Whether the browser has agreed to keep the data; null where it can't say. */
  readonly persisted: boolean | null;
  /** Bytes used and available to this site, where the browser reports them. */
  readonly usage: { readonly used: number; readonly quota: number } | null;
}

export interface MigrationRecord {
  readonly from: number;
  readonly to: number;
  /** Wall-clock time it ran, ms. */
  readonly at: number;
}

/**
 * A storage failure, typed so the interface can say something calm and specific. Playback never
 * depends on storage: callers report these and carry on.
 */
export class StorageError extends Error {
  constructor(
    readonly kind: 'quota' | 'closed' | 'failed',
    message: string,
  ) {
    super(message);
    this.name = 'StorageError';
  }
}

function storageError(error: unknown): StorageError {
  if (error instanceof StorageError) return error;
  const name = error instanceof DOMException ? error.name : '';
  if (name === 'QuotaExceededError') {
    return new StorageError('quota', 'This device has no room left for AURA to save into.');
  }
  if (name === 'InvalidStateError') {
    return new StorageError('closed', 'AURA was updated in another tab; reload to save again.');
  }
  const reason = error instanceof Error ? error.message : String(error);
  return new StorageError('failed', `Saving failed (${reason}).`);
}

interface StorageManagerLike {
  persisted?(): Promise<boolean>;
  persist?(): Promise<boolean>;
  estimate?(): Promise<{ usage?: number; quota?: number }>;
}

const storageManager = (): StorageManagerLike | null =>
  (globalThis.navigator as { storage?: StorageManagerLike } | undefined)?.storage ?? null;

async function browserStatus(): Promise<Pick<StoreStatus, 'persisted' | 'usage'>> {
  const manager = storageManager();
  const persisted = manager?.persisted ? await manager.persisted().catch(() => null) : null;
  const estimate = manager?.estimate ? await manager.estimate().catch(() => null) : null;
  return {
    persisted,
    usage:
      estimate && estimate.usage !== undefined && estimate.quota !== undefined
        ? { used: estimate.usage, quota: estimate.quota }
        : null,
  };
}

async function askToPersist(): Promise<boolean> {
  const manager = storageManager();
  return manager?.persist ? manager.persist().catch(() => false) : false;
}

/** The database AURA keeps personal data in, on this device only. */
export const DATABASE_NAME = 'aura-personalisation';
/**
 * 2: sessions (personalisation ticket 04). 3: favourites (ticket 07). 4: settings (09).
 * 5: the interface's preferences, and a meta store with the migration log (handoff 6).
 * 6: the Creative Mode removed (ADR 0023), and its events, sessions and favourites with it.
 */
export const DATABASE_VERSION = 7;
const EVENTS = 'events';
const SESSIONS = 'sessions';
const FAVOURITES = 'favourites';
const SETTINGS = 'settings';
const SETTINGS_KEY = 'personalisation';
const PREFERENCES = 'preferences';
const PREFERENCES_KEY = 'interface';
const META = 'meta';
const MIGRATIONS_KEY = 'migrations';
const ALL_STORES = [EVENTS, SESSIONS, FAVOURITES, SETTINGS, PREFERENCES];

/**
 * The schema's history, in order: each step takes the database from the version before to its
 * own. A step that changes data shapes rewrites records here, in the upgrade transaction.
 */
const MIGRATIONS: readonly {
  readonly version: number;
  upgrade(db: IDBDatabase, transaction: IDBTransaction): void;
}[] = [
  {
    version: 1,
    upgrade: (db) => db.createObjectStore(EVENTS, { keyPath: 'id', autoIncrement: true }),
  },
  { version: 2, upgrade: (db) => db.createObjectStore(SESSIONS, { keyPath: 'id' }) },
  { version: 3, upgrade: (db) => db.createObjectStore(FAVOURITES, { keyPath: 'id' }) },
  { version: 4, upgrade: (db) => db.createObjectStore(SETTINGS) },
  {
    version: 5,
    upgrade(db) {
      db.createObjectStore(PREFERENCES);
      db.createObjectStore(META);
    },
  },
  {
    version: 6,
    upgrade(_db, transaction) {
      for (const name of [EVENTS, SESSIONS, FAVOURITES]) {
        const cursor = transaction.objectStore(name).openCursor();
        cursor.onsuccess = () => {
          const at = cursor.result;
          if (!at) return;
          if (isRetiredMode((at.value as { mode?: unknown }).mode)) at.delete();
          at.continue();
        };
      }
    },
  },
  {
    // ADHD became its own Mode (ticket 04): records of its old Deep Focus Preset move with it.
    version: 7,
    upgrade(_db, transaction) {
      for (const name of [EVENTS, SESSIONS, FAVOURITES]) {
        const cursor = transaction.objectStore(name).openCursor();
        cursor.onsuccess = () => {
          const at = cursor.result;
          if (!at) return;
          const moved = withMovedPreset(at.value);
          if (moved !== at.value) at.update(moved);
          at.continue();
        };
      }
    },
  },
];

const request = <T>(req: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed.'));
  });

const transactionDone = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = transaction.onerror = () =>
      reject(transaction.error ?? new Error('IndexedDB transaction failed.'));
  });

/** Open (creating if needed) the personalisation database. */
export async function createIndexedDbStore(
  name: string = DATABASE_NAME,
  factory: IDBFactory = indexedDB,
): Promise<PersonalisationStore> {
  const open = factory.open(name, DATABASE_VERSION);
  open.onupgradeneeded = (event) => {
    const db = open.result;
    const upgrade = open.transaction;
    if (!upgrade) return;
    const from = event.oldVersion;
    const to = event.newVersion ?? DATABASE_VERSION;
    // Each step brings the database from the version before it, in order, inside the one
    // upgrade transaction: all of them apply, or none.
    for (const step of MIGRATIONS) {
      if (step.version > from && step.version <= to) step.upgrade(db, upgrade);
    }
    const meta = upgrade.objectStore(META);
    const read = meta.get(MIGRATIONS_KEY);
    read.onsuccess = () => {
      const log = (read.result as MigrationRecord[] | undefined) ?? [];
      meta.put([...log, { from, to, at: Date.now() }], MIGRATIONS_KEY);
    };
  };
  let db: IDBDatabase;
  try {
    db = await request(open);
  } catch (error) {
    throw storageError(error);
  }
  let closed = false;
  // Another tab upgrading the database: step aside at once, so it never waits on this one.
  db.onversionchange = () => {
    closed = true;
    db.close();
  };
  const transaction = (names: string | string[], mode: IDBTransactionMode) => {
    if (closed)
      throw new StorageError('closed', 'AURA was updated in another tab; reload to save again.');
    try {
      return db.transaction(names, mode);
    } catch (error) {
      throw storageError(error);
    }
  };
  const run = async <T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => IDBRequest<T>,
    storeName: string = EVENTS,
  ): Promise<T> => {
    const each = transaction(storeName, mode);
    try {
      const result = request(work(each.objectStore(storeName)));
      await transactionDone(each);
      return await result;
    } catch (error) {
      throw storageError(error);
    }
  };
  /** Several stores in one transaction, its failures typed. */
  const atomically = async (
    names: string[],
    work: (each: IDBTransaction) => Promise<void> | void,
  ) => {
    const each = transaction(names, 'readwrite');
    const done = transactionDone(each);
    try {
      await work(each);
      await done;
    } catch (error) {
      throw storageError(error);
    }
  };
  return {
    async append(event) {
      await run('readwrite', (store) => store.add(event));
    },
    async events() {
      const all = await run('readonly', (store) => store.getAll() as IDBRequest<StoredEvent[]>);
      return all.sort((a, b) => a.id - b.id);
    },
    async putSession(session) {
      await run('readwrite', (store) => store.put(session), SESSIONS);
    },
    async sessions() {
      const all = await run(
        'readonly',
        (store) => store.getAll() as IDBRequest<SessionRecord[]>,
        SESSIONS,
      );
      return all.sort((a, b) => a.startedAt - b.startedAt);
    },
    async deleteSession(id) {
      // One transaction over both stores: the session and its events go together or not at all.
      await atomically([EVENTS, SESSIONS], async (each) => {
        const events = each.objectStore(EVENTS);
        const all = (await request(events.getAll())) as StoredEvent[];
        for (const event of all) if (event.sessionId === id) events.delete(event.id);
        each.objectStore(SESSIONS).delete(id);
      });
    },
    async putFavourite(favourite) {
      await run('readwrite', (store) => store.put(favourite), FAVOURITES);
    },
    async favourites() {
      const all = await run(
        'readonly',
        (store) => store.getAll() as IDBRequest<Favourite[]>,
        FAVOURITES,
      );
      return all.sort((a, b) => a.savedAt - b.savedAt);
    },
    async deleteFavourite(id) {
      await run('readwrite', (store) => store.delete(id), FAVOURITES);
    },
    async settings() {
      const stored = await run(
        'readonly',
        (store) => store.get(SETTINGS_KEY) as IDBRequest<PersonalisationSettings | undefined>,
        SETTINGS,
      );
      return { ...DEFAULT_SETTINGS, ...stored };
    },
    async putSettings(settings) {
      await run('readwrite', (store) => store.put(settings, SETTINGS_KEY), SETTINGS);
    },
    async deleteMode(mode) {
      // One transaction: the Mode's events, sessions and favourites go together or not at all.
      await atomically([EVENTS, SESSIONS, FAVOURITES], async (each) => {
        for (const name of [EVENTS, SESSIONS, FAVOURITES]) {
          const store = each.objectStore(name);
          const all = (await request(store.getAll())) as { mode: ModeId; id: IDBValidKey }[];
          for (const record of all) if (record.mode === mode) store.delete(record.id);
        }
      });
    },
    async deleteAll() {
      await atomically(ALL_STORES, (each) => {
        for (const name of ALL_STORES) each.objectStore(name).clear();
      });
    },
    async replaceAll(data) {
      // One transaction over every personal store: a failed write (a duplicate id, a quota
      // error) aborts it, and the data from before is untouched. Preferences are the
      // interface's, and stay.
      const personal = [EVENTS, SESSIONS, FAVOURITES, SETTINGS];
      await atomically(personal, (each) => {
        for (const name of personal) each.objectStore(name).clear();
        const events = each.objectStore(EVENTS);
        for (const event of data.events) events.add(event);
        const sessions = each.objectStore(SESSIONS);
        for (const session of data.sessions) sessions.add(session);
        const favourites = each.objectStore(FAVOURITES);
        for (const favourite of data.favourites) favourites.add(favourite);
        each.objectStore(SETTINGS).put(data.settings, SETTINGS_KEY);
      });
    },
    async preferences() {
      return run('readonly', (store) => store.get(PREFERENCES_KEY), PREFERENCES);
    },
    async putPreferences(preferences) {
      await run('readwrite', (store) => store.put(preferences, PREFERENCES_KEY), PREFERENCES);
    },
    async status() {
      const migrations =
        (await run(
          'readonly',
          (store) => store.get(MIGRATIONS_KEY) as IDBRequest<MigrationRecord[] | undefined>,
          META,
        )) ?? [];
      return {
        implementation: 'indexeddb',
        schemaVersion: db.version,
        migrations,
        ...(await browserStatus()),
      };
    },
    requestPersistence: askToPersist,
    close() {
      closed = true;
      db.close();
    },
  };
}

/**
 * An in-memory store with the same contract: for tests that need many events quickly, and the
 * app's fallback where IndexedDB is unavailable. Nothing outlives the page.
 */
export function createMemoryStore(): PersonalisationStore {
  let events: StoredEvent[] = [];
  let sessions = new Map<string, SessionRecord>();
  let favourites = new Map<string, Favourite>();
  let settings: PersonalisationSettings | null = null;
  let preferences: unknown = undefined;
  let next = 1;
  return {
    append(event) {
      events.push({ ...event, id: next++ });
      return Promise.resolve();
    },
    events() {
      return Promise.resolve([...events]);
    },
    putSession(session) {
      sessions.set(session.id, session);
      return Promise.resolve();
    },
    sessions() {
      return Promise.resolve([...sessions.values()].sort((a, b) => a.startedAt - b.startedAt));
    },
    deleteSession(id) {
      events = events.filter((event) => event.sessionId !== id);
      sessions.delete(id);
      return Promise.resolve();
    },
    putFavourite(favourite) {
      favourites.set(favourite.id, favourite);
      return Promise.resolve();
    },
    favourites() {
      return Promise.resolve([...favourites.values()].sort((a, b) => a.savedAt - b.savedAt));
    },
    deleteFavourite(id) {
      favourites.delete(id);
      return Promise.resolve();
    },
    settings() {
      return Promise.resolve({ ...DEFAULT_SETTINGS, ...settings });
    },
    putSettings(next) {
      settings = next;
      return Promise.resolve();
    },
    deleteMode(mode) {
      events = events.filter((event) => event.mode !== mode);
      sessions = new Map([...sessions].filter(([, session]) => session.mode !== mode));
      favourites = new Map([...favourites].filter(([, favourite]) => favourite.mode !== mode));
      return Promise.resolve();
    },
    deleteAll() {
      events = [];
      sessions = new Map();
      favourites = new Map();
      settings = null;
      preferences = undefined;
      return Promise.resolve();
    },
    replaceAll(data) {
      const ids = new Set(data.events.map(({ id }) => id));
      if (ids.size !== data.events.length) {
        return Promise.reject(new Error('Duplicate event ids: nothing was changed.'));
      }
      events = [...data.events].sort((a, b) => a.id - b.id);
      sessions = new Map(data.sessions.map((session) => [session.id, session]));
      favourites = new Map(data.favourites.map((favourite) => [favourite.id, favourite]));
      settings = data.settings;
      next = Math.max(0, ...data.events.map(({ id }) => id)) + 1;
      return Promise.resolve();
    },
    preferences: () => Promise.resolve(preferences),
    putPreferences(next) {
      preferences = next;
      return Promise.resolve();
    },
    status: () =>
      Promise.resolve({
        implementation: 'memory',
        schemaVersion: DATABASE_VERSION,
        migrations: [],
        persisted: false,
        usage: null,
      }),
    requestPersistence: () => Promise.resolve(false),
    close() {},
  };
}

/**
 * The Local Store for the app: IndexedDB, or the in-memory store with the same contract where
 * IndexedDB can't be opened (blocked, or a private window that refuses it). The status says
 * which, so the interface can say plainly that nothing will be saved.
 */
export async function openLocalStore(
  name: string = DATABASE_NAME,
  /** Null where the browser has no IndexedDB at all. */
  factory: IDBFactory | null = (globalThis.indexedDB as IDBFactory | undefined) ?? null,
): Promise<PersonalisationStore> {
  if (!factory) return createMemoryStore();
  try {
    return await createIndexedDbStore(name, factory);
  } catch {
    return createMemoryStore();
  }
}
